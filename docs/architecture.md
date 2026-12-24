# Architecture

See also: [Operations](operations.md) · [Configuration](configuration.md)

---

## Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Vite · React 18 · TypeScript · Zustand · TanStack Query · Tailwind · Radix UI |
| **Backend** | Supabase (Postgres · GoTrue · PostgREST · Edge Functions) |
| **Auth / SSO** | Keycloak (OIDC) · oauth2-proxy |
| **DB migrations** | Liquibase |
| **Infrastructure** | Docker Compose · Caddy (public TLS edge) · Nginx (internal Supabase gateway + built frontend) · standalone backup-service |
| **i18n** | Lingui (en / ru / de) |

## Repository structure

```
.
├── src/                                 — frontend (Vite + React + TS)
├── docs/                                — public documentation (this folder)
├── infra/
│   ├── docker-compose.yml               — dev stack
│   ├── docker-compose.prod.yml          — production stack
│   ├── supabase/
│   │   ├── migrations/                  — SQL migrations
│   │   ├── liquibase/changelog-master.xml
│   │   ├── functions/                   — Edge Functions: main, account-purge, admin, api, data-export, holidays, invite, mailer, mcp, notifications, push, task-media
│   │   └── nginx.conf                   — internal gateway: /auth/v1, /rest/v1, /functions/v1, /storage/v1, /realtime/v1, /backup
│   ├── caddy/                           — public TLS edge (Caddyfile, Caddyfile.testing); runs outside docker-compose.prod.yml
│   ├── keycloak/realm/
│   │   ├── timeline-realm.json          — dev realm
│   │   └── timeline-realm.prod.json     — production baseline
│   ├── backup-service/                  — backup/restore service
│   └── scripts/                         — dev/prod compose, deploy, Keycloak realm sync
├── tests/                               — DB integration tests (RLS, RPC, cron)
├── notes/                               — local working notes (gitignored, absent on a fresh clone)
└── Makefile
```

Frontend layering rules (features / application / shared/domain / shared/ui) are
described in [`AGENTS.md`](../AGENTS.md) §3.

## Auth flow

```
Browser → Caddy → web (SPA)
SPA     : supabase.auth.signInWithOAuth({ provider: 'keycloak' }) → GoTrue /auth/v1 → Keycloak (OIDC) → Supabase session
Logout  : /oauth2/sign_out → oauth2-proxy backend logout → Keycloak end-session (id_token_hint) → /
```

**Sign out** ends the GoTrue session of this browser only (`scope: 'local'`); its other tabs
follow, and until the next sign-in `/auth` sends `prompt=login`, so that a Keycloak session
that is still alive does not let the browser straight back in. **Sign out on all devices**
first ends the person's Keycloak sessions (Edge Function `sessions`), then every GoTrue
session. An access token already issued stays valid until it expires (`GOTRUE_JWT_EXP`, a
day); an open website notices earlier, since on a return to the tab it asks GoTrue whether
the session still exists, at most every five minutes.

In production Caddy serves the public paths (`/`, `/app*`, `/demo*`, `/invite*`,
`/privacy*`, `/terms*`, `/support*`, static assets, `/.well-known/motio.json`) straight from `web`,
and oauth2-proxy stays the catch-all for everything else. The plain `Browser → oauth2-proxy → Keycloak →
Supabase` chain describes the **dev stack**, where port 5173 belongs to the proxy.

> **Important.** Keycloak is the identity store: accounts, credentials and
> password resets live there, and the Admin Console is where an administrator
> manages them. Two user-facing flows start in the app itself — self-service
> sign-up (`/auth?intent=register` opens the Keycloak registration form via
> OIDC `prompt=create`) and account deletion (`DeleteAccountWizard`, RPC from
> migration 0074). The app's admin panel shows users as an overview
> (access + storage) and does not replace IAM.

## Keycloak Realm-as-Code

Realm settings are applied automatically on every production deploy by the
`infra/scripts/keycloak-ensure-*.sh` scripts (client secret, client URLs,
SSL-required, branding, frontend URL, session policy, brute-force protection,
password policy, user profile — first/last name stay optional on sign-up).
The realm JSON import is used only for the initial realm bootstrap.

Baseline export of the current production realm:

```bash
infra/scripts/keycloak-export-realm-baseline.sh .env infra/keycloak/realm/timeline-realm.prod.json
```

Manual drift check:

```bash
infra/scripts/keycloak-realm-drift-audit.sh .env
```

The client's `rootUrl / baseUrl / redirectUris / webOrigins` and the realm's
`attributes.frontendUrl` are normalized from the current `.env` via
`keycloak-ensure-client-urls.sh` and `keycloak-ensure-realm-frontend-url.sh` — this
lets the testing stack stay self-contained when importing the production baseline.

---

## Edge Functions

Routed through `main` under `/functions/v1/`: `account-purge`, `admin`, `api`,
`data-export`, `holidays`, `invite`, `mailer`, `mcp`, `notifications`, `push`,
`sessions`, `task-media`. The subsections below cover the ones with a non-trivial contract.

The notification bell reads through the `inbox_list` database function (migration
0166, one PostgREST call); `notifications` only changes them (read, unread,
delete).

Task reminders (migrations 0190 and 0193) use `tasks.reminder_days_before` to count
back from the start date. A null value disables the reminder. For enabled reminders,
`tasks.reminder_time_minutes` sets the local time in minutes after midnight (0–1439).
A null time defaults to 09:00, including for existing reminders.

Every minute, backup-service calls `fire_task_reminders()` before sending queued push
notifications. The function uses the assignee's `profiles.time_zone`, falling back to
`tasks.reminder_time_zone` and then UTC. It writes a `task_reminder` notification when
the chosen time arrives, at most once per assignee per task in 12 hours. If the job
runs late, it catches up on reminders less than three hours overdue and skips those
scheduled after their due time.

Notifications for tracked projects (migration 0195) are written by row triggers on
`milestones` (insert; a change of the date — migration 0196), `project_activity` (insert), `project_members` and
`customer_contacts` (insert, update, delete). They go to active members who have the
project in `project_tracking`, never to the person who made the change. Contact edits
of one project by one person collapse into one unread notification per ten minutes; a
change to a client's contact produces one notification per recipient, whatever number
of that client's projects they track. The notification carries `project_id` and a name
snapshot; for a milestone its title and date travel in `task_title_snapshot` and
`task_start_date_snapshot`.

### `api`

The workspace API — other systems read a workspace and import absences —
called with a workspace token (`Authorization: Bearer motio_…`), not by the app. The gateway
gives `/functions/v1/api/` its own rate limit (`public_api_limit`, 5 r/s per IP)
and no CORS. The function hashes the token, resolves the workspace and the token's
scopes, and calls the `api_*` database functions (migrations 0156 and 0187, EXECUTE
for `service_role` only).
Contract and examples: [API](api.md).

### `mcp`

A Model Context Protocol server over the same read-only half of the workspace
API: an AI assistant reads one workspace with a workspace token that has the
`read` scope. Stateless Streamable HTTP, `POST` only, tools only; every tool
calls the same `api_*` functions through the code the API uses
(`_shared/workspaceApiRead.ts`), so the two cannot drift apart. Own rate limit in
the gateway (`mcp_limit`), no CORS, browser origins refused.
Reference: [MCP server](mcp.md).

### `admin`

| Action | Purpose |
|---|---|
| `bootstrap.sync` | makes sure the reserve super-admin account exists (called by the deploy scripts) |
| `system.status` | Admin → System: service probes through the gateway, latest release from GitHub (cached 6 h, `MOTIO_UPDATE_CHECK`), server settings as yes/no |
| `system.testEmail` | sends a test email to the calling admin (once a minute) |
| `system.signIn` | Admin → System → Sign-in checks: the realm (sign-up, address confirmation, mail) and each identity provider (Trust Email, Sync mode, group mappers), read only, with advice (`_shared/signInChecks.ts`) |
| `system.report` | counts for the support report; the client adds versions and switches and leaves out anything personal |
| `settings.list` / `settings.update` | Admin → Settings: server switches (see below) |
| `users.list` | user overview |
| `users.diagnose` | Admin → Users → Details: the Keycloak account, providers, groups, where super admin comes from, and a read-only preview of the group sync |
| `workspaces.list` / `workspaces.update` / `workspaces.delete` | workspace management |
| `workspaces.members` / `workspaces.setMemberRole` / `workspaces.removeMember` | a workspace's members for a super admin; changes go to the workspace's member history (the owner stays) |
| `invites.list` / `invites.revoke` | Admin → Invitations: open invitations across workspaces |
| `audit.list` | Admin → Activity log |
| `superAdmins.list` | super-admin overview |

> `users.create` / `users.update` / `users.delete` / `users.resetPassword` and
> `superAdmins.create` / `superAdmins.delete` **return an error by design** — user
> lifecycle and privilege assignment are managed in Keycloak.

**Server settings** (`instance_settings`, 0176): switches for optional behaviour,
listed in `_shared/instanceSettingsRegistry.ts` (a byte-for-byte copy lives in
`src/shared/contracts/`), every default off. The function reads the table with a
30-second cache (`admin/instanceSettings.ts`); whoami hands the values the app needs
to every signed-in client (`useInstanceSetting`). An unreadable table means every
default. The older `KEYCLOAK_*_FROM_GROUPS=true` keys still turn their switch on.
The command line writes the same table through psql (`infra/scripts/motio-settings.sh`).

**Activity log** (`admin_audit_log`, 0181–0182): after every successful changing
action the handler writes one entry; what is kept is decided per action in
`_shared/adminAudit.ts` (ids, roles, setting keys and values — no emails or message
bodies). The group sync and the command line write entries without an actor. The
table is append-only for `service_role` and closed to clients; names are looked up
when the log is read.

### `invite`

- creates, lists, accepts, declines and cancels workspace invitations; accepting
  adds the user to the workspace and syncs realm roles to workspace roles;
- an invitation is a row in `workspace_invites`: whoever signs in with that email
  sees it in the notifications and can accept it, so the email is a way to bring
  the person in, not the invitation itself;
- someone with an account: their Keycloak account is only read, never changed
  (an invitation does not enable a blocked account or mark an email verified); the
  email goes out when the realm has SMTP, and a failed email leaves the invitation
  waiting;
- no account and the realm has SMTP: creates the Keycloak + Supabase identity and
  Keycloak mails the set-up link; no account and no SMTP: only the invitation row
  (rules: `_shared/inviteDelivery.ts`).

`admin` → `workspaces.addMember` lets a super admin put an existing account into a
workspace directly, without an invitation; workspace admins still invite.

Workspaces from groups (server setting `groups.workspaces`, or `KEYCLOAK_WORKSPACES_FROM_GROUPS=true`; self-hosted only):
`admin` → `superAdmins.whoami`, which every signed-in client calls when Motio
opens, also reads the person's Keycloak groups and adds the memberships the
mappings in `group_workspace_mappings` give (rules: `_shared/groupWorkspaces.ts`,
sync: `admin/groupWorkspaces.ts`). It answers `workspacesChanged`, and the client
reloads its workspace list before it would create a first workspace. Memberships
the sync created are recorded in `group_workspace_grants`, with the role the group
gave (0177); only those can be taken away again (`groups.removeOnLeave`), and only
their role follows the groups (`groups.syncRoles`) while nobody changed it by hand. Both tables: RLS on, no
policies, service role only (0174). Mappings: `groupWorkspaces.list` / `create` /
`delete`, super admins only. Off (the default): whoami answers as before, with no
request to Keycloak.

### `task-media`

| Endpoint | Description |
|---|---|
| `POST /functions/v1/task-media` | upload an image; validates membership + quotas; writes to the private bucket `task-media` and metadata to `public.task_media` |
| `GET /functions/v1/task-media/:id?token=…` | validates the token, redirects to a short-lived signed Storage URL; falls back to legacy `bytea` |
| `POST /functions/v1/task-media/:id/revoke` | revokes the access token (owner or workspace admin) |
| `DELETE /functions/v1/task-media/:id` | deletes the blob from Storage + the row from `public.task_media` (owner or workspace admin); a picture still shown somewhere stays, and the answer is `200 { "success": true, "kept": true }` |

**Storage:**

- `tasks.description` stores the URL to the `task-media` endpoint; a subtask keeps its
  pictures as `{ id, token }` references in `task_subtasks.images` (at most 10), and the
  client builds the URL, so a changed self-host domain doesn't break them;
- metadata (`workspace_id`, `owner_id`, `byte_size`, `storage_path`, access token
  hash) lives in `public.task_media`;
- binary data lives in the private bucket `task-media`;
- the web app prepares a picture before it uploads it (`src/shared/lib/prepareTaskImage.ts`,
  rules in `src/shared/domain/taskImagePreparation.ts`): JPEG and HEIC/HEIF, and WebP and
  AVIF whose header rules out animation and transparency, are redrawn upright as a JPEG
  with the long side at most 2048 px. From 2.5 to 1 the short side is held to 2048 px
  instead, within 16.7 million pixels in total. Location and other metadata are gone after
  that. Everything else goes up as it is. The 5 MB cap is checked on the result.

**Garbage collection:**

- the server has the last word (`_shared/taskMediaReferences.ts`): after checking the
  caller's rights, `DELETE` looks for the picture in `tasks.description`,
  `task_subtasks.images`, comments that are not deleted and project notes
  (`project_activity.content`), in every workspace, since a copied description opens the
  picture by the same address. The file is deleted only if every lookup answered and none
  of them found it; a failed lookup keeps it and is written to the function's log. The
  answer never says where the picture is shown. A new place that can hold a picture has to
  be added to that list. The cost of the caution is an occasional leftover file, for
  example when an app asks for the deletion before it has saved the text without the
  picture;
- when a task description is saved, the frontend diffs it against the previous text and
  offers the pictures that disappeared for deletion: for a one-off task that is the text
  the person started from, never a teammate's newer one; for an occurrence of a repeating
  series it is the copy the card holds, which live sync may already have replaced. The
  frontend asks for a deletion only if no description or subtask in the workspace still
  references the picture;
- when a task is deleted (single / bulk / series), the frontend asks the same way for all
  its linked images;
- cleanup calls are fire-and-forget — a GC failure does not block the main operation,
  and the task stays consistent.

**Legacy migration (from `bytea` to Storage):**

```bash
node infra/scripts/migrate-task-media-to-storage.mjs --env-file .env
```

---

## Server description (`/.well-known/motio.json`)

The mobile apps connect to any Motio server by its address and need its public client
key. Every server says it at one fixed address, without sign-in:

```json
{ "schema": 1, "name": "Motio", "version": "0.10.100", "anonKey": "<VITE_SUPABASE_ANON_KEY>" }
```

- The web build makes the file (`vite/serverDescription.ts`) from the values the bundle
  itself is built with, so the two cannot drift apart. Without a key in the build
  environment there is no file, and the address answers 404; with the service key there by
  mistake there is no file either, only a warning in the build output.
- `schema` grows only with an incompatible change: the apps skip fields they do not know.
  Nothing secret goes in here.
- The web nginx serves it with `Cache-Control: no-cache`. In every Caddyfile its route
  stands above `/.well-known*`, which belongs to Keycloak.

---

## Android app updates

The private bucket `app-releases` (0198) holds the current signed APK and
`android/latest.json` with `package`, `versionCode`, `versionName` and `sha256`. The
Android app reads the file with the user's session
(`GET /storage/v1/object/authenticated/app-releases/android/latest.json`), downloads
`android/Motio-<versionName>-<versionCode>.apk` when the person asks for it, checks the
hash, package and signing key, and opens the system installer.

The website reads the same file for the first installation: the page `/app/android` shows
the version and opens a signed link to the APK that lives for five minutes. The page and
the links to it exist only in a build with `VITE_ANDROID_APP=true`.

Any signed-in user can read the bucket; there is no write policy, so only the service key
can publish. Upload the APK first, then `latest.json`. An empty bucket means "no updates".

---

## Live sync

Teammates see each other's changes without reloading. Everything goes over one Realtime
WebSocket per tab; row-level security decides what reaches whom, exactly as for reads.

| Channel | Opened | Carries | On an event |
|---|---|---|---|
| `planner-live-<workspace>` | while the planner is open | Postgres changes on `tasks`, `milestones`, `time_off`, `task_comments` (counts only) | re-reads the changed rows in batches (~320 ms) |
| open-card channels | while a task card is open | Postgres changes on that task's `task_subtasks` and `task_comments` | re-reads the subtask list, or the one comment |
| `task-drafts:<task>` | while a task card is open, desktop, `VITE_FEATURE_TASK_LIVE_DRAFTS` | Presence: what each person is typing (a subtask, an edit of one, a comment — up to 500 characters, at most ~3 updates a second) and that someone edits the description | shows teammates' drafts semi-transparent; nothing is stored |

- **Missed events are caught up, not lost.** After a reconnect and when the tab becomes
  visible again, the planner reconciles what changed since its last sync, and an open card
  re-reads its subtasks and newest comments. One return to the tab is one reconcile; while
  the channel is healthy it runs at most once a minute, since realtime already delivers changes.
- **Deletes arrive live too.** The subscriptions filter on `workspace_id`, so `tasks`,
  `milestones`, `time_off` and `task_subtasks` use `REPLICA IDENTITY FULL` (0131, 0158, 0163):
  with the default identity a DELETE carries only the primary key and never matches the filter.
- **The drafts channel is private.** Migration 0159 puts the rules on `realtime.messages`:
  members of the task's workspace may join and listen, editors may publish, and a private
  channel with any other topic is refused (the public Postgres-changes channels are
  governed by table RLS instead). Realtime creates `realtime.messages` only once a client first connects, so on
  a brand-new self-hosted install the migration skips the rules and `install.sh` applies
  the same file again on the next update.
- **Deletes need a readable row.** Realtime sends an `UPDATE` only to subscribers who may
  read the new row. Comments are soft-deleted, so members may read a deleted comment's
  row (migration 0161) — a trigger empties its text, mentions and notification preview the
  moment `deleted_at` is set. Every read in the app still filters `deleted_at is null`.
- **Last write wins, except for the description.** Other fields are saved as soon as they
  change (the title when its field loses focus), and the later save wins. The description of a non-repeating task is saved through
  `update_task_description_if_unchanged` (migration 0162): only while the stored text is
  still the one the person started from (compared by SHA-256). Otherwise nothing is
  written, the draft stays, and the card asks which version to keep. Discard in the card
  rolls back only the person's own edits, and only where a teammate hasn't changed the
  field since.

---

## Admin Console

Page: `/app/admin` — super admins only, reachable by direct URL (no in-app links,
by design). Access is the Keycloak realm role `app_super_admin`, checked against
Keycloak on every request; the `super_admins` table only caches the directly
assigned role. `KEYCLOAK_SUPER_ADMIN_FROM_GROUPS=true` (off by default) also
counts the role inherited from a group or composite role, without caching it.
The console speaks the interface language (en, ru, de). The SPA still redirects the old `/admin/users` address to
`/app/admin/users`, but that only applies where the SPA serves the path: in
production Caddy hands the whole `/admin*` prefix to the Keycloak console.

| Section | Capabilities |
|---|---|
| **Overview** (`/app/admin`) | system at a glance: counts and storage assembled from the data the other sections fetch, plus the app version |
| **Users** (`/app/admin/users`) | user overview, workspace ownership, storage usage |
| **Workspaces** (`/app/admin/workspaces`) | rename / delete workspace, add a member directly |
| **Group access** (`/app/admin/group-access`) | only with `KEYCLOAK_WORKSPACES_FROM_GROUPS=true` (self-hosted): map a Keycloak group to a workspace and a role |
| **Easter eggs** (`/app/admin/easter-eggs`) | assign a daily-brief egg to one person, a mail domain, a workspace, or everyone |
| **Broadcast** (`/app/admin/broadcast`) | announcements and service notices, sent by email or shown as an in-app banner; an in-app announcement takes a title in any of ru, en, de, and a German reader without German text sees English |
| **Backups** (`/app/admin/backups`) | create / upload / download / rename / delete / restore |
| **System** (`/app/admin/system`) | version and available update, service health, what is switched on, test email |
