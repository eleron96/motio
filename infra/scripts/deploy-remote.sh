#!/usr/bin/env bash
set -euo pipefail

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
host="${1:-${DEPLOY_HOST:-root@94.141.162.237}}"
remote_dir="${DEPLOY_PATH:-/opt/new_toggl}"

echo "Deploy target: ${host}:${remote_dir}"

# Каждый шаг гейта печатает своё время и умирает по будильнику. Без этого
# деплой молчит, и зависший шаг неотличим от работающего: 2026-09-04 набор
# юнит-тестов деградировал на форках до 23 минут, и вместо диагноза мы дважды
# убили живой процесс, потому что не видели ни стадии, ни секунд. Лимиты взяты
# с шестикратным запасом к замерам того же дня (lint 5 c, typecheck 8 c,
# тесты 27 c, каталоги 3 c) — они ловят зависание, а не медленную машину.
gate_step() {
  local label="$1" limit="$2"
  shift 2

  local started=$SECONDS
  "$@" &
  local step_pid=$!

  # Будильник: ждёт лимит и добивает шаг, если тот всё ещё жив.
  ( sleep "$limit"; kill -TERM "$step_pid" 2>/dev/null || true ) &
  local alarm_pid=$!

  # stderr гасится, чтобы будильник не печатал "Terminated: 15" поверх
  # осмысленного сообщения ниже.
  local status=0
  wait "$step_pid" 2>/dev/null || status=$?
  kill "$alarm_pid" 2>/dev/null || true
  wait "$alarm_pid" 2>/dev/null || true

  local elapsed=$((SECONDS - started))
  if [[ $status -ne 0 ]]; then
    if (( elapsed >= limit )); then
      echo "Gate step '${label}' hit its ${limit}s limit and was killed after ${elapsed}s."
      echo "Something is hanging, not merely slow — check that vitest.config.ts still uses pool \"threads\"."
    else
      echo "Gate step '${label}' failed after ${elapsed}s."
    fi
    exit 1
  fi

  echo "gate: ${label} ok in ${elapsed}s"
}

# Pre-deploy gate. rsync below ships the working tree as-is and the server-side
# `vite build` does not typecheck, so this is the only thing standing between a
# local edit and production. Runs before the first rsync: if it fails, nothing
# has left the machine and prod is untouched.
#
# The clean-tree check is not redundant with the test run — an uncommitted edit
# can be perfectly valid (and vite.config.ts is not even part of tsconfig.app),
# yet still not be the code you think you are deploying.
if [[ "${DEPLOY_SKIP_CHECKS:-0}" != "1" ]]; then
  if [[ -n "$(git -C "${root_dir}" status --porcelain)" ]]; then
    git -C "${root_dir}" status --short
    echo "Refusing to deploy: the working tree is not clean (see above)."
    echo "Commit or stash the changes — or re-run with DEPLOY_SKIP_CHECKS=1 if you mean it."
    exit 1
  fi
  gate_started=$SECONDS
  gate_step lint 180 npm --prefix "${root_dir}" run lint
  gate_step typecheck 180 npm --prefix "${root_dir}" run typecheck
  gate_step tests 300 npm --prefix "${root_dir}" run test
  # Каталоги переводов — единственная проверка CI, которой здесь не было, и
  # ровно она однажды пропустила на прод релиз с красной сборкой: extract,
  # запущенный, когда в дереве лежали лишние файлы, записал в .po ссылки на то,
  # чего в репозитории нет. Дерево на этом шаге уже чистое, поэтому любая
  # правка, которую внесёт extract, означает устаревшие каталоги.
  gate_step lingui:extract 180 npm --prefix "${root_dir}" run lingui:extract
  gate_step lingui:compile 180 npm --prefix "${root_dir}" run lingui:compile
  if [[ -n "$(git -C "${root_dir}" status --porcelain -- src/locales)" ]]; then
    git -C "${root_dir}" status --short -- src/locales
    echo "Refusing to deploy: the locale catalogs were out of date (see above)."
    echo "They have just been regenerated — review and commit src/locales, then deploy again."
    exit 1
  fi
  echo "Pre-deploy gate passed in $((SECONDS - gate_started))s."
else
  echo "!!! Pre-deploy checks SKIPPED (DEPLOY_SKIP_CHECKS=1) !!!"
fi

rsync_output="$(
  rsync -az --itemize-changes \
    --exclude '.git' \
    --exclude '.claude/' \
    --exclude 'node_modules' \
    --exclude 'dist' \
    --exclude '.env' \
    --exclude '*.p8' \
    --exclude 'notes/' \
    --exclude 'infra/seeds/' \
    --exclude 'infra/backups' \
    --exclude 'infra/web-assets-archive/' \
    --exclude 'infra/caddy/Caddyfile' \
    "${root_dir}/" "${host}:${remote_dir}/"
)"

if [[ -n "${rsync_output}" ]]; then
  printf "%s\n" "${rsync_output}"
fi

keycloak_theme_changed="false"
if printf "%s\n" "${rsync_output}" | grep -q 'infra/keycloak/themes/'; then
  keycloak_theme_changed="true"
fi

# The tree is synced without --delete, so a file removed from the login theme
# would stay on the server and Keycloak would keep rendering it. The theme
# folder holds nothing of the server's own: mirror it exactly.
theme_output="$(
  rsync -az --delete --itemize-changes \
    "${root_dir}/infra/keycloak/themes/" "${host}:${remote_dir}/infra/keycloak/themes/"
)"
if [[ -n "${theme_output}" ]]; then
  printf "%s\n" "${theme_output}"
  keycloak_theme_changed="true"
fi

remote_release_env=""
if [[ -n "${NEXT_VERSION:-}" ]]; then
  remote_release_env="NEXT_VERSION=$(printf '%q' "$NEXT_VERSION") "
fi
# PULL_IMAGES=1: also fetch the newest build of every image (prod-compose.sh).
if [[ "${PULL_IMAGES:-}" == "1" ]]; then
  remote_release_env+="PULL_IMAGES=1 "
fi

# motio-caddy binds a single file (/opt/new_toggl/infra/caddy/Caddyfile -> /etc/caddy/Caddyfile).
# Plain rsync replaces the file via rename, which breaks that bind mount until the container restarts.
# Sync the Caddyfile in-place to keep the inode stable.
rsync -az --inplace \
  "${root_dir}/infra/caddy/Caddyfile" \
  "${host}:${remote_dir}/infra/caddy/Caddyfile"

# Supabase gateway also binds a single file
# (/opt/new_toggl/infra/supabase/nginx.conf -> /etc/nginx/nginx.conf).
# Keep inode stable so `nginx -s reload` inside prod-compose picks up updates.
rsync -az --inplace \
  "${root_dir}/infra/supabase/nginx.conf" \
  "${host}:${remote_dir}/infra/supabase/nginx.conf"

ssh "$host" "cd '${remote_dir}' && ${remote_release_env}bash infra/scripts/prod-compose.sh"

if [[ "${keycloak_theme_changed}" == "true" ]]; then
  echo "Keycloak theme changes detected. Recreating keycloak to flush theme cache."
  ssh "$host" "cd '${remote_dir}' && docker compose -f infra/docker-compose.prod.yml --env-file .env up -d --force-recreate --no-deps keycloak"
fi

ssh "$host" "cd '${remote_dir}' && if docker compose -f infra/docker-compose.prod.yml --env-file .env ps -q gateway >/dev/null 2>&1; then \
  host_hash=\$(sha1sum '${remote_dir}/infra/supabase/nginx.conf' | awk '{print \$1}'); \
  container_hash=\$(docker exec infra-gateway-1 sha1sum /etc/nginx/nginx.conf 2>/dev/null | awk '{print \$1}' || true); \
  if [ -z \"\$container_hash\" ] || [ \"\$host_hash\" != \"\$container_hash\" ]; then \
    docker compose -f infra/docker-compose.prod.yml --env-file .env up -d --force-recreate --no-deps gateway >/dev/null && echo 'Gateway container recreated (nginx.conf updated).'; \
  fi; \
fi"

ssh "$host" "cd '${remote_dir}' && bash infra/scripts/ensure-caddy-network-access.sh"

ssh "$host" "if docker ps --format '{{.Names}}' | grep -qx 'motio-caddy'; then \
  host_hash=\$(sha1sum '${remote_dir}/infra/caddy/Caddyfile' | awk '{print \$1}'); \
  container_hash=\$(docker exec motio-caddy sha1sum /etc/caddy/Caddyfile 2>/dev/null | awk '{print \$1}' || true); \
  if [ -n \"\$container_hash\" ] && [ \"\$host_hash\" != \"\$container_hash\" ]; then \
    docker restart motio-caddy >/dev/null && echo 'Caddy container restarted (Caddyfile updated).'; \
  fi; \
  docker exec motio-caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 && echo 'Caddy config reloaded.' || (docker restart motio-caddy >/dev/null && echo 'Caddy container restarted (reload failed).'); \
fi"

if [[ "${RUN_FIREWALL_HARDEN:-0}" == "1" && "${SKIP_FIREWALL_HARDEN:-0}" != "1" ]]; then
  bash "${root_dir}/infra/scripts/harden-firewall.sh" "$host"
else
  echo "Skipping firewall hardening (set RUN_FIREWALL_HARDEN=1 to enforce)."
fi

scp "${host}:${remote_dir}/VERSION" "${root_dir}/VERSION"
scp "${host}:${remote_dir}/infra/releases.log" "${root_dir}/infra/releases.log"
scp "${host}:${remote_dir}/CHANGELOG.md" "${root_dir}/CHANGELOG.md"
scp "${host}:${remote_dir}/CHANGELOG.en.md" "${root_dir}/CHANGELOG.en.md"

echo "Deployment finished. Synced VERSION, CHANGELOGs and infra/releases.log from server."
