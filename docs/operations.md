# Operations

Running Motio locally, deploying to production and testing, releases, migrations, backups.

- [Local development](#local-development)
- [Production (local prod stack)](#production-local-prod-stack)
- [Remote deploy (production)](#remote-deploy-production)
- [Releases and versioning](#releases-and-versioning)
- [Testing stand](#testing-stand)
- [Migrations (Liquibase)](#migrations-liquibase)
- [Backup / Restore](#backup--restore)
- [Security checklist](#security-checklist)

See also: [Configuration](configuration.md) · [Architecture](architecture.md) · [Troubleshooting](troubleshooting.md) · [API](api.md) · [MCP server](mcp.md) · [Self-hosting](self-hosting/README.md)

---

## Local development

```bash
make up      # full local stack
make down    # stop
make logs    # follow logs
```

`make up`:

- creates/updates `.env`;
- generates `JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY`, `OAUTH2_PROXY_COOKIE_SECRET`;
- brings up `db`, `keycloak-db`, `keycloak`, `auth`, `rest`, `functions`, `gateway`,
  `web`, `oauth2-proxy` (`backup` / `realtime` / `storage` start only in `up-prod`);
- applies Liquibase migrations;
- calls `bootstrap.sync` to make sure the reserve super-admin account exists.

### URLs

| Service | URL |
|---|---|
| App | http://localhost:5173 |
| Public landing | http://localhost:5173/ |
| Private app | http://localhost:5173/app |
| Keycloak | http://localhost:8081 |
| Supabase Gateway health | http://localhost:8080/health |
| Supabase Auth health | http://localhost:8080/auth/v1/health |
| Postgres | `localhost:54322` |

All of this is open to your computer only: `make up` publishes its ports on
`127.0.0.1`, and `npm run dev` listens on `localhost:8080`. Keep it that way: the
database and Keycloak have default passwords here, and anyone who can reach a Vite 5
dev server (`--host`, `0.0.0.0`) can run code on your computer (GHSA-p4f5-76q4-ffq7).

### Alternative mode — Supabase CLI

```bash
npm run dev:local
```

If the `supabase` CLI is not found, the script falls back to `dev-compose`. For full
parity with production behavior, use `make up`.

### npm scripts

```bash
npm run dev               # Vite dev server only
npm run dev:compose       # full dev stack via docker compose
npm run dev:local         # Supabase CLI mode (fallback → dev:compose)
npm run build
npm run lint
npm run typecheck         # tsc for src/ and e2e/ (CI gate)
npm run test              # unit + component
npm run test:watch
npm run test:integration  # DB integration suite (also gates CI)
npm run test:backup       # backup-service crons (node:test, also gates CI)
npm run test:e2e          # browser tests on /demo (Playwright, also gates CI; e2e/README.md)
npm run lingui:extract    # extract translatable strings
npm run lingui:compile    # compile .po → .js
```

To run the integration suite locally against the same database CI uses:

```bash
bash infra/scripts/ci-test-db.sh
npm run test:integration
```

---

## Production (local prod stack)

```bash
make up-prod
```

What `up-prod` does (in order):

- requires a fully populated `.env` (see [Configuration](configuration.md));
- validates the required invite-only variables;
- applies Keycloak realm settings via the `infra/scripts/keycloak-ensure-*.sh` scripts
  (client secret, client URLs, SSL-required, branding, frontend URL, session policy,
  brute-force protection, password policy, user profile, locales, password on the
  registration form);
- backs up `keycloak-db` before the new Keycloak starts, so a version upgrade can be
  undone from that dump (if `AUTO_KEYCLOAK_PRE_SYNC_BACKUP=true`; the very first
  deploy backs up after the start);
- runs the Keycloak realm drift audit (audit-only by default);
- rebuilds the backup and notification worker from the deployed source, as does the testing stack;
- snapshots the database and uploaded files before new service images start
  (`prod-snapshot.sh`, if `AUTO_PRE_START_SNAPSHOT` is not `false`);
- takes a pre-migration backup (if `AUTO_PRE_MIGRATION_BACKUP=true`);
- applies Liquibase migrations;
- bumps the patch version in `VERSION`, moves `Unreleased` into
  `CHANGELOG.md` / `CHANGELOG.en.md`, and appends an entry to `infra/releases.log`;
- builds the frontend image (`infra/web/Dockerfile`) and starts `web + oauth2-proxy`
  (if the build fails, the release artifacts are rolled back).

Related commands:

```bash
make down-prod
make logs-prod                # logs of the LOCAL prod stack
make keycloak-backup-db
make keycloak-audit-realm
make keycloak-export-realm
```

---

## Remote deploy (production)

```bash
make deploy                       # alias for deploy-remote
NEXT_VERSION=0.10.0 make deploy   # with an explicit version
```

`infra/scripts/deploy-remote.sh`:

1. **pre-deploy gate** — refuses to deploy a dirty working tree, then runs `lint`,
   `typecheck`, `test`, `lingui:extract` and `lingui:compile`. Any diff under
   `src/locales` after the last two stops the deploy with *"Refusing to deploy: the
   locale catalogs were out of date"* — the catalogs have just been regenerated, so
   review and commit `src/locales`, then deploy again. The gate runs before the first
   rsync, so a failure leaves production untouched. Bypass for emergencies (drops the whole
   gate, the clean-tree check included): `DEPLOY_SKIP_CHECKS=1 make deploy`;
2. rsyncs the local working tree to the server (`.env`, `notes/`, `dist/`,
   `node_modules/` etc. are excluded — the server `.env` is managed by hand over SSH);
3. runs `prod-compose.sh` on the server (migrations, Keycloak ensure scripts,
   frontend build — see `up-prod` above);
4. the version bump and changelog rotation happen **on the server**;
5. pulls the updated `VERSION`, `CHANGELOG.md`, `CHANGELOG.en.md` and
   `infra/releases.log` back into the local repo.

**What a release costs returning visitors.** The version and the release-notes chunk
reach the app through `<meta>` tags in `index.html` (written at build time by
`vite/releaseArtifacts.ts`), not through the JavaScript, and libraries live in their
own `vendor-*` chunks — so a release that changes no frontend code leaves every
cached file valid, and a frontend release keeps the vendor chunks. Before the
new web image starts, the deploy copies the running release's `/assets` into
`infra/web-assets-archive/` on the server (files older than 7 days are dropped;
rsync never touches it) and nginx falls back to it, so a tab opened before the
release still loads its lazy chunks; an open tab is offered «Update» once the new
version is out. Text assets are pre-compressed at build time (`.br`, `.gz`,
`infra/web/precompress.mjs`) and served as is.

After a successful deploy, commit the synced release artifacts:

```bash
make release-sync
```

Post-deploy minimum: check that the app is reachable, the auth flow works
(sign-in/sign-out), and the server logs are clean:

```bash
ssh root@<prod-server> "cd /opt/new_toggl && docker compose -f infra/docker-compose.prod.yml --env-file .env logs --since 15m"
```

### CI

`.github/workflows/ci.yml` runs on every push and pull request:

- **lint-test-build** — `npm run lint` (no errors, and no more warnings than
  `--max-warnings` in `package.json`) → code health ratchet (`npm run check:health`:
  fails on new unused files, exports or dependencies, new files over 600 lines, new
  direct Supabase access in features outside their stores or new cross-feature
  component imports; the known backlog is in `infra/scripts/code-health-baseline.json`)
  → SQL security lint (`infra/scripts/lint-security-definer.sh`) → `npm run typecheck`
  → Edge Functions typecheck (`infra/scripts/check-edge-functions.sh`, Deno 2.1.4;
  any type error fails) → i18n catalogs up to date (`lingui:extract`, then
  `git diff --exit-code src/locales`) → `npm run test` → `npm run test:backup`
  (backup-service, `node:test`) → `npm run build`.
- **integration-tests** — `infra/scripts/ci-test-db.sh` provisions the Supabase
  Postgres and applies the Liquibase migrations, then `npm run test:integration`
  runs against it.
- **e2e** — builds the app (placeholder Supabase values: `/demo` needs no
  backend), installs Playwright's Chromium and runs `npm run test:e2e`: the
  `/demo` sandbox served with `vite preview`, mouse drags on the desktop timeline
  and touch gestures on a phone screen. On failure the report and traces are
  attached to the run (`playwright-report`). What it covers: `e2e/README.md`.

`.github/workflows/image-scan.yml` runs `infra/scripts/scan-images.sh` every Monday,
on demand and when an image reference changes: Trivy lists the HIGH and CRITICAL
vulnerabilities with a fix upstream in every image Motio runs. The table is on the
run page (and an artifact). It never fails; upgrades go through a release
([Self-hosting → Security](self-hosting/security.md)).

`.github/workflows/codeql.yml` runs GitHub's CodeQL on every push to `main` and
`codex/main-current` (documentation-only pushes are skipped), every Wednesday and
on demand: it reads the TypeScript and JavaScript of the app, the Edge Functions
and the scripts, plus the workflow files, and looks for security mistakes — user
input reaching SQL, HTML, a request address or a redirect. Findings are in the
repository's **Security → Code scanning** tab (pick the branch in the filter);
tests and locale catalogs are left out. The run does not fail on findings.

Dependabot alerts are switched on in the repository settings (not by a file):
GitHub compares `package-lock.json` and `docs-site/package-lock.json` with its
advisory database and lists vulnerable packages under **Security → Dependabot**.
Alerts only — no pull requests are opened, and there is no `dependabot.yml`.
Packages the Edge Functions import as `npm:` have no lockfile and are not covered.

#### Self-hosted upgrade test

`.github/workflows/selfhost-upgrade.yml` runs `infra/scripts/selfhost-upgrade-test.sh`
every Sunday, on demand (one release or all) and when the installer, the move to
PostgreSQL 17, the Keycloak ensure scripts or the compose files change. It is not
part of CI: each release takes 20–40 minutes. For each of v0.10.61 (on a Realtime
limited to 0.1 CPU, where the move to 17 once stopped with «45 vs 91»), v0.10.65
and the newest tag, with the real `install.sh` at every step:

1. Install that release (proxy mode, loopback ports), add a workspace with 300
   tasks, a file in storage and a Realtime client.
2. `update` to the commit under test. Then everything runs: containers, gateway,
   GoTrue, storage, Keycloak, web, the sign-in redirect to the public Keycloak
   address, a Realtime join. Row counts and the file are the same. From PostgreSQL
   15, the move reports identical data and the default privileges in `public` are
   those of 15 (17 would grant `anon` on new objects).
3. A task written, then `rollback`: the old release runs again on its old
   PostgreSQL, `public` and `storage` are byte for byte as before the update, the
   task is gone.
4. `update` again (from 15: the move starts over).
5. From 15: a backup set with a PostgreSQL 17 copy under a PostgreSQL 15 release
   must be refused before anything stops.
6. `backup`, a task written, `restore`: the data is back as at the backup.

On failure the run page has the step and the logs (artifact). The same script runs
on any machine with Docker, for example the testing server in its own folder and
instance (AGENTS.md §5.6 p.8). It removes everything it created afterwards (`--keep`
leaves it), only for an instance it created itself:

```bash
infra/scripts/selfhost-upgrade-test.sh --from v0.10.61 --slow-realtime --work /opt/motio-upgrade-test/work
```

The fast checks of the same area are part of `npm run test`:
`src/test/smoke/pgUpgradeHelpers.test.ts` (the helpers of the move: dump lists,
roles, extensions, the catalog comparison) and
`src/test/smoke/keycloakEnsureScripts.test.ts` (every `keycloak-ensure-*.sh` runs
in `prod-compose.sh`, `test-compose.sh` and `install.sh`; `realm-smtp` in
`install.sh` only).

#### Upgrading a bundled image

1. Pick the version (a stable line where there is one) and scan it first:
   `IMAGES="<image:tag>" infra/scripts/scan-images.sh`.
2. Read the upstream breaking changes for every version in between and check them
   against our configuration.
3. Check the configs without a stack: `caddy adapt` of all three Caddyfiles must give
   the same JSON on the old and new Caddy; `nginx -t` of `infra/supabase/nginx.conf`
   and `infra/web/nginx.conf` with `--add-host` for the upstream names.
4. Change every reference (`git grep` the old tag: compose files, `infra/web/Dockerfile`,
   docs, AGENTS.md), deploy to testing and compare public routes, sign-in redirects
   and API answers with production.
4a. Images that follow a version line (`keycloak:26.8`, `caddy:2.11`,
   `nginx:1.30-alpine`, `postgres:15-alpine`, `liquibase:4.27`) keep the tag when a
   patch comes out, and a deploy never pulls: on our servers they stay at the build
   fetched first. `PULL_IMAGES=1 make deploy-testing` and `PULL_IMAGES=1 make deploy`
   pull those images, and the base images of `web` and `backup`, before anything
   starts (`infra/scripts/pull-line-images.sh`); the snapshot and the Keycloak dump
   are taken as on any deploy. Docker Hub limits anonymous pulls per address and the
   provider's shared IPv6 prefix is often out of them (`429 Too Many Requests`): an
   official image it refuses is taken from `public.ecr.aws/docker/library` instead.
   Self-hosted installs pull on every `install.sh update`.
5. `motio-caddy` on production and testing runs outside compose: a new Caddy reaches
   them only by recreating the container (command above), keeping its volumes.
6. Keycloak changes its database on start and cannot go back by image. Rehearse on a
   copy of a Keycloak database first and check registration, sign-in, password reset,
   invitations and external providers. `prod-compose.sh` dumps `keycloak-db` before
   the new Keycloak starts (`infra/backups/keycloak/`); to go back, put the old image
   back in compose and run `infra/scripts/restore-keycloak.sh <dump>`, which stops
   Keycloak, restores the dump and starts it again. The login theme keeps no
   `template.ftl` of its own, so it renders on any Keycloak version.
7. GoTrue, Storage and Realtime migrate their own schemas on start (Storage from
   1.81 one-way). `prod-compose.sh` therefore snapshots the database and uploaded
   files before the new images start — see «Roll back a service upgrade».

#### Roll back a service upgrade

Every production deploy first runs `infra/scripts/prod-snapshot.sh` (unless
`AUTO_PRE_START_SNAPSHOT=false`): a consistent physical copy of the database taken
while it runs (`pg_basebackup`), the storage volume with its xattrs, and the list of
running images, in `infra/backups/snapshots/<time>/` (mode 700, newest 5 kept). The
`pre-migrate-*.dump` taken later is a dump after the services have migrated, so it
cannot undo a service upgrade; the snapshot can. To go back, on the server:

```bash
cd /opt/new_toggl
snap=infra/backups/snapshots/<time>
vol=supabase_db_data_pg17     # PostgreSQL 17; a snapshot of PostgreSQL 15 (PG_VERSION 15) goes to supabase_db_data
c="docker compose -f infra/docker-compose.prod.yml --env-file .env"
$c stop auth rest realtime storage functions backup gateway db
docker run --rm -v $vol:/d debian:12-slim sh -c 'rm -rf /d/* /d/.[!.]*'
docker run --rm -i -v $vol:/d debian:12-slim tar --numeric-owner -C /d -xzf - < $snap/db.tar.gz
docker run --rm -v supabase_storage_data:/s debian:12-slim sh -c 'rm -rf /s/* /s/.[!.]*'
docker run --rm -i -v supabase_storage_data:/s debian:12-slim \
  tar --numeric-owner --xattrs --xattrs-include='*' -C /s -xzf - < $snap/storage.tar.gz
```

Then put the old image tags back in `infra/docker-compose.prod.yml` (they are in
`$snap/images.txt`) and start the stack: `$c up -d db` and, once it is healthy,
`$c up -d` followed by `$c restart gateway` (§9.1 of AGENTS.md). Anything written
after the snapshot is lost, so roll back right after a failed upgrade. To check a
snapshot without touching production, restore it into scratch volumes the same way
and compare row counts and files.

#### Moving to PostgreSQL 17

Releases from 0.10.66 run PostgreSQL 17 (`supabase/postgres:17.6.1.136`) in the
volume `supabase_db_data_pg17`. The first deploy of such a release moves the data
there by itself: `prod-compose.sh` and `test-compose.sh` (and `install.sh` on
self-hosted servers) call `infra/scripts/pg-upgrade-17.sh` before they start the
database. It is a logical copy, with a stop of everything that uses the database
for about a minute (Keycloak and the web front keep running):

1. PostgreSQL 15 starts on the old volume `supabase_db_data`, the new GoTrue,
   Storage and Realtime bring their schemas up to date there (the script waits
   for each to log that it is done: GoTrue serving, Storage started, Realtime's
   tenant set-up; a quiet period is not enough, a slow Realtime pauses before its
   tenant migrations), and the script records a fingerprint: the catalog (tables, columns, functions with their
   privileges, policies, triggers, publications, roles) and the row count and a
   checksum of every table in `public`, `auth` and `storage`.
2. A dump with the PostgreSQL 17 tools goes to `infra/backups/pg-upgrade/<time>/`
   (mode 700, with the fingerprints; nothing deletes it).
3. PostgreSQL 17 starts on the new volume, the same services create their
   schemas, and the script loads roles and password hashes, the `public` schema,
   the data of `auth` and `storage`, the publication of live updates, and
   Motio's triggers and policies on `auth.users`, `storage.objects` and
   `realtime.messages`.
4. A second fingerprint must match the first; any difference stops the deploy
   with PostgreSQL 15 untouched.

The old volume is only read: it is the rollback. To go back, deploy the previous
release (its compose file points at `supabase_db_data` and PostgreSQL 15); what
was written on PostgreSQL 17 in between stays only in the 17 volume. When a
release with PostgreSQL 17 is deployed again after that, the script notices that
PostgreSQL 15 ran after the move, keeps the old 17 copy as
`earlier-pg17.tar.gz` in the new `pg-upgrade` folder and moves again from
PostgreSQL 15. Keep `supabase_db_data` for a few weeks, then remove it with
`docker volume rm supabase_db_data`.

New databases are created with byte-order text sorting (`builtin` provider,
`C.UTF-8`), as PostgreSQL 15 had, and with `infra/supabase/db/motio-init.sql`:
it gives `postgres` (GoTrue and storage-api connect as it) the rights on the
`auth` and `storage` schemas that newer images no longer give it.

**CI does not gate production.** `main` is not protected and `make deploy` rsyncs the
local working tree to the server, so a red CI run stops nothing — 0.9.67 shipped to
production with the "i18n catalogs up to date" step failing. The only mandatory
barrier before production is the pre-deploy gate in `deploy-remote.sh`, and it
deliberately runs a smaller set than CI — no SQL security lint, no `npm run build`,
no integration tests. Check the pipeline separately after pushing:
`gh run list --branch $(git branch --show-current) --limit 1`.

---

## Releases and versioning

- `VERSION` holds the current version; the patch part is bumped automatically on every
  production deploy (or set explicitly via `NEXT_VERSION=X.Y.Z`).
- Open tabs show «A new version of Motio is available» only when the minor or major
  number goes up (0.10.x → 0.11.0, `isNotableUpdate` in
  `src/shared/domain/versionCompare.ts`). Patch releases reach people quietly, on the
  next page load. So an important release — one everybody should load now — goes out
  with `NEXT_VERSION=0.11.0` (the next minor), not with the automatic patch bump.
- The full release path in one command (changelog entry + commit + push + deploy + sync):

  ```bash
  make release MSG="fix(planner): ..." RU="..." EN="..." [TYPE=changed]
  ```

- Adding a changelog entry without deploying:

  ```bash
  make logchange RU="..." EN="..." [TYPE=changed]
  ```

- **GitHub Releases publish themselves** when the working branch is merged into `main`:
  the `Release` workflow (`.github/workflows/release.yml`) runs
  `infra/scripts/release-publish.sh` on every push to `main`. It tags the version in
  `VERSION` at each merge (versions deployed in between get no tag of their own) and
  creates a public GitHub Release only when there is real user-facing content. The working
  branch is merged into `main` when the owner decides to cut a release, not after every
  deploy, so one Release collects every version deployed since the previous Release: its
  notes are the changelog sections from the current version down to the last released one,
  each under its own heading. A Release that failed to publish turns the run red: check
  `gh run list --workflow Release --limit 1` after the merge.

  The manual path stays as a fallback (a retry, or Actions being down). Run it from
  `main`; it is idempotent and picks up a tag the workflow has already pushed:

  ```bash
  make release-publish
  ```

---

## Testing stand

The testing environment is fully isolated from production.

| | Production | Testing |
|---|---|---|
| Deploy | `make deploy` | `make deploy-testing` |
| Compose script | `prod-compose.sh` | `test-compose.sh` |
| Caddy config | `Caddyfile` | `Caddyfile.testing` |
| Release | `make release` | `make release-testing` |

- `make deploy-testing` does **not** touch `VERSION`/changelogs and syncs nothing back.
- The testing server is shared with another project, whose host nginx owns ports
  80/443 and `127.0.0.1:8081`. So on testing:
  - the host nginx terminates TLS for `test.motio.nikog.net`
    (`infra/nginx/motio-test.conf`, installed by hand into
    `/etc/nginx/sites-available/motio-test`; certificate from `certbot --nginx`)
    and proxies to `motio-caddy`, which listens on `127.0.0.1:8088` only and
    keeps all routing (`Caddyfile.testing`);
  - Keycloak is **shared** with that project: realm `timeline` lives in its
    Keycloak 26.1 (container `ids-checker-keycloak`, `127.0.0.1:8081`, served
    under `/auth`), and one master admin manages both realms at
    `https://check-ifc.nikog.webtm.ru/auth/admin/`. The realm's frontend URL stays
    `https://test.motio.nikog.net`, so issuer and public paths match production;
    `Caddyfile.testing` adds the `/auth` prefix when proxying. Our own
    `keycloak`/`keycloak-db` only start with the `own-keycloak` compose profile;
    `auth`, `functions` and `oauth2-proxy` join the `ids-checker_default`
    network, and the testing `.env` points the internal Keycloak URLs at
    `http://ids-checker-keycloak:8080/auth`. The login theme is synced into
    `/opt/keycloak-themes/timeline`, which that Keycloak mounts; a theme change
    restarts it (ids-checker sign-in blinks for ~30 s). Registration in the
    testing realm is closed.

  `motio-caddy` is not part of compose. To recreate it:

  ```bash
  docker run -d --name motio-caddy --restart unless-stopped \
    --network infra_default -p 127.0.0.1:8088:80 \
    -v /opt/motio-test/infra/caddy/Caddyfile:/etc/caddy/Caddyfile:ro \
    -v caddy_data:/data -v caddy_config:/config caddy:2.11
  bash /opt/motio-test/infra/scripts/ensure-caddy-network-access.sh
  ```

  Do not run `harden-firewall.sh` there: the firewall belongs to the shared server.
- `deploy-testing.sh` hard-blocks deploying to the production server.
- A tracked release on testing:

  ```bash
  make release-testing MSG="feat(...): ..." RU="..." EN="..." [TYPE=changed] [NEXT_VERSION=X.Y.Z]
  ```

  Bumps `VERSION`, moves `Unreleased` into both changelogs, records history in
  `infra/testing-releases.log`, commits/pushes the artifacts, and runs
  `make deploy-testing` without touching production.
- The `.env` on the testing server is completely separate — all secrets are its own.
- Test data: `make seed-testing` (re)builds the "Motio QA Playground" workspace from
  the `/demo` seed (`src/features/demo/lib/demoSeed.ts`), with dates around today. It
  is shared by the QA accounts of the testing Keycloak: `qa.alice` (owner, admin),
  `qa.bob` and `qa.carol` (editors), `qa.dave` (viewer), all `…playground@motio.test`;
  `qa.newbie` is left out for first sign-in tests. Rerun it at any time: only that
  workspace is replaced. Keycloak is read, not changed, so the accounts and their
  passwords must already exist there. `seed-testing.sh` refuses the production server.
  To add real people as well, put `SEED_TESTING_EXTRA_MEMBERS=email:role,email:role`
  (role `admin`, `editor` or `viewer`) into the testing server's `.env`: personal
  addresses stay out of the repository and survive every rerun. This matters for a
  super admin in particular — one without any workspace is treated as the reserve
  service account and sent straight to the admin console.

## Server settings on testing and production

Optional extras are server settings (**Admin → Settings**, all off by default; see
[Configuration → Server settings](configuration.md#server-settings)). Besides the
admin console they can be read and changed over ssh:

```bash
make settings CONTOUR=testing                          # list
make settings CONTOUR=testing SET=timeline.density=on
make settings CONTOUR=testing RESET=timeline.density   # back to the default (off)
make settings CONTOUR=prod                             # production: asks before changing anything
```

Who changed what — in the console, from the command line or through the group
sync — is in **Admin → Activity log** (`/app/admin/activity`, table
`admin_audit_log`).

`infra/scripts/settings-remote.sh` runs `infra/scripts/motio-settings.sh` in the
deployed checkout (psql in the `db` container), so the server needs a deploy that
has it. A change reaches the backend within 30 seconds and people at their next
visit. No rebuild, no restart.

---

## Maintenance page

For work that takes the services down for more than a moment — upgrading
Keycloak, the database, the storage service — Caddy can answer every request to
the site with a "Motio is being updated" page (English, Russian, German; it
reloads itself every 30 seconds) and `503` with `Retry-After`. Nothing reaches
the services behind it meanwhile.

```bash
make maintenance CONTOUR=testing             # is it on?
make maintenance CONTOUR=testing STATE=on
make maintenance CONTOUR=testing STATE=off
make maintenance CONTOUR=prod STATE=on       # production: asks first
```

What to know:

- The switch is a file, `/data/motio-maintenance`, in the Caddy container's data
  volume. It survives a restart of Caddy and of the server, so the page stays
  until `STATE=off`. Check with `make maintenance CONTOUR=…` after the work.
- It needs Caddy running. While the whole server reboots there is nobody to
  serve the page; people see a connection error for that minute.
- A tab that is already open keeps showing the app until its next request fails.
  For people who are working, announce the window with an in-app banner first
  ([In-app announcements](#in-app-announcements)).
- To check the services while the page is up, ask them from the server itself,
  past Caddy: `docker exec infra-gateway-1 wget -qO- http://127.0.0.1:8080/health`
  (the app itself: `docker exec motio-caddy wget -qO- http://web:80/`).
- The page is in the `(maintenance)` snippet of all three Caddyfiles
  (`infra/caddy/`); `src/test/smoke/maintenancePage.test.ts` keeps them the same.

---

## Migrations (Liquibase)

- SQL files: `infra/supabase/migrations/*.sql`
- Master changelog: `infra/supabase/liquibase/changelog-master.xml`

Manual run:

```bash
docker compose -f infra/docker-compose.prod.yml --env-file .env run --rm migrate
```

**Adding a new migration:**

1. Create `infra/supabase/migrations/00xx_name.sql`.
2. Add a matching `changeSet` to `infra/supabase/liquibase/changelog-master.xml`
   (without it Liquibase will not apply the migration).
3. A new table needs an explicit `GRANT ... TO authenticated, service_role` in the same
   migration: migrations are applied as `supabase_admin`, so Supabase's default grants
   never fire and the table answers `42501` on testing and production. Never
   `GRANT ... TO anon`.
4. A `SECURITY DEFINER` function needs `REVOKE ALL ON FUNCTION ... FROM public, anon`
   in the same migration — or an entry in
   `infra/scripts/security-definer-allowlist.txt` if clients are meant to call it.
   Neither one, and the `lint-security-definer.sh` step fails CI.
5. Keep migrations idempotent and self-contained: an `EXECUTED` row in
   `databasechangelog` is not proof that the object is still alive in the database.
6. Run `migrate`.

Audit helper: `make audit-migrations`.

---

## Backup / Restore

### What is backed up, and where

Every night (`BACKUP_CRON`, 03:00) backup-service runs these steps in order. A failed
step is reported to GlitchTip and does not stop the next one; `BACKUP_HEARTBEAT_URL` is
pinged only when all of them succeeded.

| Step | On the server (`infra/backups`) | In S3 |
|---|---|---|
| `db` — Supabase DB (`public`, `auth`, `storage`: users, workspaces, tasks, comments, file records) | `daily-*.dump`, `BACKUP_RETENTION_COUNT` newest | `daily-*.dump[.age]`, rotated 14 days / 8 weeks / 12 months |
| `files` — uploaded files (avatars, task media) | — (the live volume) | `files/<path in the volume>[.age]`, one copy per file; a deleted file's copy stays `BACKUP_FILES_DELETED_GRACE_DAYS` (90) |
| `keycloak` — logins, passwords, realm | `keycloak/*.dump` | `keycloak/*.dump[.age]`, same rotation as `db` |
| `metabase` — dashboards (when `METABASE_DB_URL` is set) | `metabase/*.dump` | `metabase/*.dump[.age]`, same rotation |
| `bucket-budget` — size of the bucket | — | warning from `BACKUP_S3_WARN_GB`, failed step from `BACKUP_S3_ALARM_GB` |

With `BACKUP_AGE_RECIPIENT` set, everything in S3 is encrypted with that age public key
(`.age` suffix) and only the owner's private key can read it back. Data exports
(`user-exports`) are not copied: they are short-lived copies of data that is backed up
anyway. Older `storage-*.tar.gz` archives in S3 predate the per-file copies; the newest 7
are kept as a fallback.

`backup-service` under `/backup`:

| Method | Endpoint |
|---|---|
| `GET` | `/backup/backups` |
| `POST` | `/backup/backups` |
| `POST` | `/backup/backups/upload` *(binary, name in `x-backup-name`)* |
| `GET` | `/backup/backups/:name/download` |
| `PATCH` | `/backup/backups/:name` |
| `DELETE` | `/backup/backups/:name` |
| `POST` | `/backup/backups/:name/restore` |
| `POST` | `/backup/storage-backups` *(manual local archive of uploaded files; requires `STORAGE_BLOBS_DIR`, otherwise 501)* |
| `POST` | `/backup/backups/run-nightly` *(runs the nightly backup now; 200 with per-step results, 500 if a step failed, 409 if another job runs)* |

**Restore flow:**

1. creates a safety backup `pre-restore-*`;
2. runs `pg_restore` for the schemas in `BACKUP_SCHEMAS`;
3. restores grants for the `auth` role;
4. drops GoTrue's connections to the DB.

### Disaster recovery (restoring onto a clean server)

The standard restore assumes a database with a matching schema (the same server). On a
freshly initialized DB `pg_restore --clean --exit-on-error` fails, so before loading
the dump:

1. Drop the objects pre-created by the image, create empty schemas
   (`pg_restore --schema` does not create the schemas themselves) and put back
   `btree_gist`, the one extension that lives in `public` (dropping `public` removes
   it, and `time_off_no_overlap` needs it):

   ```sql
   DROP SCHEMA IF EXISTS storage CASCADE;
   DROP SCHEMA IF EXISTS auth CASCADE;
   DROP SCHEMA IF EXISTS public CASCADE;
   CREATE SCHEMA public; CREATE SCHEMA auth; CREATE SCHEMA storage;
   CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;
   ```

2. Create the missing roles that the dump GRANTs to:
   `CREATE ROLE metabase_ro NOLOGIN;`

3. Load the dump **without** `--clean`, as `supabase_admin`:

   ```bash
   pg_restore --single-transaction --exit-on-error --no-owner \
     --schema public --schema auth --schema storage \
     --dbname "$DB_URL" <file>.dump
   ```

4. Then follow steps 3–4 of the standard restore (`auth` grants, restart
   GoTrue/storage).

### Restoring from S3 (the server is gone)

You need the S3 credentials (`S3_*`) and, if the copies are encrypted, the age private
key (`AGE-SECRET-KEY-1…`) kept off the server. Without that key the S3 copies cannot be
read.

1. Bring the stack up on the new server (deploy, `.env` with the same `S3_*`), so the
   database, storage volume and the backup image exist.
2. Put the private key on the server (`/root/restore/owner-key.txt`, mode 600) and pull a
   decrypted set — the newest dumps and every file (`--database <key>` picks an older dump):

   ```bash
   docker compose -f infra/docker-compose.prod.yml --env-file .env run --rm \
     -v /root/restore:/restore backup \
     node restoreFromS3.js --out /restore/set --identity /restore/owner-key.txt
   ```

   Result: `set/database/*.dump`, `set/keycloak/*.dump`, `set/metabase/*.dump`,
   `set/files/…`.
3. Database: load `set/database/<dump>` as in *Disaster recovery* above.
4. Files: pack them and restore into the storage volume. The script snapshots the
   volume first and then rebuilds the xattrs storage-api needs from `storage.objects`
   (without them it answers 500), so the database must already be restored:

   ```bash
   tar czf /root/restore/storage-from-s3.tar.gz -C /root/restore/set/files .
   infra/scripts/restore-storage.sh /root/restore/storage-from-s3.tar.gz
   ```

5. Logins: `infra/scripts/restore-keycloak.sh /root/restore/set/keycloak/<dump>`.
6. Restart `auth`, `storage`, then `gateway` (see [Troubleshooting](troubleshooting.md#container-restarts-break-the-gateway-connect-failed)).
7. Delete `/root/restore` and the key file from the server.

**Drills.** The test stand runs the same S3 path against a local stand-in (`backup-s3`
in `docker-compose.testing.yml`) with a test-only age key
(`/root/motio-backup-drill/test-age-key.txt` on the test server). Drill of 2026-10-27:
plaintext and encrypted nightly runs, a deleted file kept under a tombstone, a full set
pulled and decrypted, the dump loaded into a fresh `supabase/postgres` (all 58 tables
matched the live row counts except one later `auth.audit_log_entries` row), files
restored with `restore-storage.sh` and served again as `200 image/png`.
It found and fixed: S3 uploads rejected without `Content-Length` by the current AWS SDK,
the missing `btree_gist` step above, and the missing xattrs on restored files.

---

## In-app announcements

Two channels reach users: email (Admin → Broadcast) and a banner inside the
product. Pick per message — email for anything people should keep, a banner for
"here is what changed" that belongs where they already are.

Banners are written in Admin → Broadcast, with the channel switch set to the
in-app option. The form takes both locales, the level and the audience, and
either publishes straight away or keeps the text as a draft.

Below the form is the history, where every announcement carries its state —
draft, scheduled, live or finished — and a `⋯` menu:

- **Edit** — opens the announcement in its own dialog; the form above always
  means "new announcement". Editing does not reach people who already closed it.
- **Duplicate** — copies the wording into a new announcement, leaving the
  original alone.
- **Publish again** — sets a new window (a start date in the future schedules it)
  and offers to clear the dismissals, which is what brings the announcement back
  to people who have already closed it.
- **Show again to everyone** — clears the dismissals on their own.
- **Unpublish / Publish** — takes it off, or puts a draft up.
- **Delete** — removes the announcement and its delivery history.

The console's overview page carries a Messaging summary built from the same
data: which announcement is on screen for users right now, how many are
scheduled or still drafts, and where the last email broadcast got to.

Each person sees an announcement once: closing it writes a row into
`app_announcement_reads`, keyed by (announcement, user), so a banner dismissed on
the desktop stays dismissed on the phone. Nothing has to be cleaned up
afterwards — an expired `ends_at` simply stops the announcement.

The same thing can be done in SQL when the admin console is out of reach:

```sql
insert into public.app_announcements
  (title_ru, title_en, body_ru, body_en, level, audience_kind, ends_at, published, created_by)
values (
  'Мобильная версия обновилась',
  'The mobile app got a rebuild',
  'Разделы листаются свайпом, списки открываются сразу.',
  'Sections swipe sideways and the lists are right there.',
  'info',            -- 'info' draws a strip; 'critical' interrupts with a modal
  'all_active',      -- or 'domain' / 'workspace' with audience_value set
  now() + interval '14 days',
  true,
  (select id from auth.users where email = 'you@example.com')
);

-- pull one back before its window ends
update public.app_announcements set published = false where id = '<uuid>';

-- how it landed
select count(*) from public.app_announcement_reads where announcement_id = '<uuid>';

-- show it again to everyone who closed it
delete from public.app_announcement_reads where announcement_id = '<uuid>';
```

## Security checklist

Before going to production:

- rotate all dev secrets in `.env`;
- set strong passwords and cookie secrets;
- restrict CORS / origins;
- enable HTTPS and `OAUTH2_PROXY_COOKIE_SECURE=true`;
- restrict the backup endpoint with network rules;
- run `make check-prod-secrets` (the deploy is blocked if OIDC secrets are empty or
  use dev/default values).
