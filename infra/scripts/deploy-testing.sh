#!/usr/bin/env bash
set -euo pipefail

# Deploy to the TESTING server (72.56.34.157).
# This script is intentionally separate from deploy-remote.sh to avoid
# accidentally touching the production server or its release artifacts.
#
# Differences from deploy-remote.sh:
#   - Hardcoded to test host only (no fallback to prod IP)
#   - Calls test-compose.sh instead of prod-compose.sh
#   - Does NOT rotate VERSION / CHANGELOG itself; tracked test releases are handled by release-testing.sh
#   - Does NOT sync VERSION / CHANGELOG / release logs back
#   - Syncs Caddyfile.testing instead of Caddyfile

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
host="${1:-root@72.56.34.157}"
remote_dir="/opt/motio-test"

# Safety: refuse to deploy to production IP
prod_ip="94.141.162.237"
if [[ "$host" == *"$prod_ip"* ]]; then
  echo "ERROR: deploy-testing.sh must not target the production server ($prod_ip)." >&2
  exit 1
fi

echo "Deploy target (TESTING): ${host}:${remote_dir}"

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
    --exclude 'infra/caddy/Caddyfile.testing' \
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

# Sync Caddyfile.testing as the server's Caddyfile (in-place to keep inode stable)
rsync -az --inplace \
  "${root_dir}/infra/caddy/Caddyfile.testing" \
  "${host}:${remote_dir}/infra/caddy/Caddyfile"

# Sync nginx.conf in-place
rsync -az --inplace \
  "${root_dir}/infra/supabase/nginx.conf" \
  "${host}:${remote_dir}/infra/supabase/nginx.conf"

# Run test-compose.sh on the remote server
# PULL_IMAGES=1: also fetch the newest build of every image (test-compose.sh).
remote_pull_env=""
if [[ "${PULL_IMAGES:-}" == "1" ]]; then
  remote_pull_env="PULL_IMAGES=1 "
fi
ssh "$host" "cd '${remote_dir}' && ${remote_pull_env}bash infra/scripts/test-compose.sh"

if [[ "${keycloak_theme_changed}" == "true" ]]; then
  # The test server's Keycloak is shared with ids-checker (its login blinks for
  # ~30 s); test-compose.sh has already synced the theme into its mount.
  echo "Keycloak theme changes detected. Restarting the shared Keycloak to flush theme cache."
  ssh "$host" "docker restart ids-checker-keycloak >/dev/null"
fi

ssh "$host" "cd '${remote_dir}' && if docker compose -f infra/docker-compose.prod.yml -f infra/docker-compose.testing.yml --env-file .env ps -q gateway >/dev/null 2>&1; then \
  host_hash=\$(sha1sum '${remote_dir}/infra/supabase/nginx.conf' | awk '{print \$1}'); \
  container_hash=\$(docker exec infra-gateway-1 sha1sum /etc/nginx/nginx.conf 2>/dev/null | awk '{print \$1}' || true); \
  if [ -z \"\$container_hash\" ] || [ \"\$host_hash\" != \"\$container_hash\" ]; then \
    docker compose -f infra/docker-compose.prod.yml -f infra/docker-compose.testing.yml --env-file .env up -d --force-recreate --no-deps gateway >/dev/null && echo 'Gateway container recreated (nginx.conf updated).'; \
  fi; \
fi"

ssh "$host" "cd '${remote_dir}' && bash infra/scripts/ensure-caddy-network-access.sh"

ssh "$host" "if docker ps --format '{{.Names}}' | grep -qx 'motio-caddy'; then \
  docker exec motio-caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 && echo 'Caddy config reloaded.' || (docker restart motio-caddy >/dev/null && echo 'Caddy container restarted (reload failed).'); \
fi"

if [[ "${RUN_FIREWALL_HARDEN:-0}" == "1" && "${SKIP_FIREWALL_HARDEN:-0}" != "1" ]]; then
  DEPLOY_HOST="$host" bash "${root_dir}/infra/scripts/harden-firewall.sh" "$host"
else
  echo "Skipping firewall hardening (set RUN_FIREWALL_HARDEN=1 to enforce)."
fi

# NOTE: We intentionally do NOT sync VERSION/CHANGELOG/release logs back.
# Testing release artifacts are prepared locally by release-testing.sh.

echo "Testing deployment finished."
