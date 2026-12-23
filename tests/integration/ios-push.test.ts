import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import {
  TEST_USER_IDS,
  TEST_WORKSPACE_IDS,
  closeTestPool,
  loadFixture,
  withRollback,
} from "../helpers/setup-test-db";

const { bob, charlie, alice } = TEST_USER_IDS;
const workspace = TEST_WORKSPACE_IDS.bobShared;
const installation = randomUUID();
const token = "ab".repeat(32);
const kinds = ["task_assigned", "task_updated", "comment_mention", "task_reminder"];
const environments = ["development", "production"];

type Binding = {
  user?: string;
  installation?: string;
  token?: string;
  environment?: string;
  language?: string;
  kinds?: string[];
  /** The session_id claim of the caller's token; absent when not given. */
  session?: unknown;
};
type Delivery = {
  notification_id: string;
  binding_id: string;
  token: string;
  environment: string;
  language: string;
  kind: string;
  workspace_id: string;
  task_id: string;
  badge: number;
  attempt: number;
};

// Each call runs as the same role as its real caller, including rejected
// requests. A savepoint keeps the surrounding fixture usable after an error.
async function rpc<T extends Record<string, unknown>>(
  db: PoolClient, sql: string, params: unknown[], user?: string,
): Promise<T[]> {
  await db.query("savepoint rpc_call");
  try {
    if (user !== undefined) await db.query("select set_config('request.jwt.claim.sub', $1, true)", [user]);
    await db.query(user === undefined ? "set local role service_role" : "set local role authenticated");
    const response = await db.query<T>(sql, params);
    await db.query("reset role");
    return response.rows;
  } catch (error) {
    await db.query("rollback to savepoint rpc_call");
    throw error;
  } finally {
    await db.query("release savepoint rpc_call");
  }
}

function heartbeat(db: PoolClient, env = environments) {
  return rpc(db, "select public.ios_push_heartbeat($1)", [env]);
}

async function register(db: PoolClient, options: Binding = {}) {
  await db.query("select set_config('request.jwt.claims', $1, true)",
    [JSON.stringify({ session_id: options.session })]);
  const [row] = await rpc<{ binding: string | null }>(
    db, "select public.register_ios_push($1, $2, $3, $4, $5) as binding",
    [options.installation ?? installation, options.token ?? token, options.environment ?? "development",
      options.kinds ?? kinds, options.language ?? "ru"],
    options.user ?? bob,
  );
  return row.binding;
}

function claim(db: PoolClient, env = environments, limit = 24) {
  return rpc<Delivery>(db, "select * from public.claim_ios_push($1, $2)", [env, limit]);
}

function finish(db: PoolClient, delivery: Delivery, outcome: string) {
  return rpc(db, "select public.finish_ios_push($1, $2, $3, $4)",
    [delivery.notification_id, delivery.binding_id, delivery.attempt, outcome]);
}

async function task(db: PoolClient) {
  await loadFixture(db, "account-deletion.sql");
  const { rows } = await db.query<{ id: string }>(`
    with st as (
      insert into public.statuses (workspace_id, name, color) values ($1, 'iOS', '#123456') returning id
    ), ty as (
      insert into public.task_types (workspace_id, name) values ($1, 'iOS') returning id
    )
    insert into public.tasks (workspace_id, title, start_date, end_date, status_id, type_id)
    select $1, 'Test task', current_date, current_date, st.id, ty.id from st, ty returning id
  `, [workspace]);
  return rows[0].id;
}

async function notify(db: PoolClient, id: string | null, kind = "task_assigned", user: string = bob) {
  // now() would be the fixture transaction's start, before registration.
  const { rows } = await db.query<{ id: string }>(`
    insert into public.user_notifications (recipient_user_id, workspace_id, task_id, type, created_at)
    values ($1, $2, $3, $4, clock_timestamp()) returning id
  `, [user, workspace, id, kind]);
  return rows[0].id;
}

async function signIn(db: PoolClient, user: string = bob) {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.sessions (id, user_id, created_at) values (gen_random_uuid(), $1, now()) returning id", [user]);
  return rows[0].id;
}

function signOut(db: PoolClient, session: string) {
  return db.query("delete from auth.sessions where id = $1", [session]);
}

async function savedSession(db: PoolClient, binding: string | null) {
  const { rows } = await db.query<{ session_id: string | null }>(
    "select session_id from public.ios_push_devices where binding_id = $1", [binding]);
  return rows.map((row) => row.session_id);
}

describe("native iOS alert delivery (0194)", () => {
  afterAll(closeTestPool);

  it("only exposes the two user RPCs to signed-in clients, with no token table access", async () => {
    await withRollback(async (db) => {
      for (const role of ["anon", "authenticated"]) {
        const rights = await db.query<{ name: string; allowed: boolean }>(`
          select p.proname as name, has_function_privilege($1::name, p.oid, 'EXECUTE') as allowed
          from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('register_ios_push','unregister_ios_push','claim_ios_push',
                              'ios_push_heartbeat','finish_ios_push')
        `, [role]);
        expect(rights.rows).toHaveLength(5);
        expect(rights.rows.filter((r) => r.allowed).map((r) => r.name).sort())
          .toEqual(role === "anon" ? [] : ["register_ios_push", "unregister_ios_push"]);
        const tables = await db.query<{ protected: boolean }>(`
          select relrowsecurity and not has_table_privilege($1::name, oid, 'SELECT, INSERT, UPDATE, DELETE') as protected
          from pg_class where relnamespace = 'public'::regnamespace
            and relname in ('ios_push_devices','ios_push_workers','ios_push_deliveries')
        `, [role]);
        expect(tables.rows).toHaveLength(3);
        expect(tables.rows.every((r) => r.protected)).toBe(true);
      }
      await expect(register(db, { user: "" })).rejects.toMatchObject({ code: "42501" });
      for (const bad of [{ token: "x".repeat(64) }, { token: "a".repeat(33) },
        { environment: "test" }, { language: "xx" }, { kinds: ["export_ready"] }]) {
        await expect(register(db, bad)).rejects.toMatchObject({ code: "22023" });
      }
    });
  });

  it("returns no binding without a fresh heartbeat for this environment and removes stale registrations", async () => {
    await withRollback(async (db) => {
      await task(db);
      expect(await register(db)).toBeNull();
      await heartbeat(db, ["production"]);
      expect(await register(db)).toBeNull();
      const active = await register(db, { environment: "production" });
      expect(active).toBeTruthy();
      await heartbeat(db, ["development"]);
      expect(await register(db, { environment: "production" })).toBeNull();
      expect(await register(db)).toBeTruthy();
      await db.query("update public.ios_push_workers set last_seen_at = now() - interval '4 minutes'");
      expect(await register(db)).toBeNull();
      await heartbeat(db);
      expect(await register(db)).toBeTruthy();
      await heartbeat(db, []);
      expect(await register(db)).toBeNull();
      expect((await db.query("select 1 from public.ios_push_devices")).rowCount).toBe(0);
    });
  });

  it("lets the worker recover during an outage, but drops the binding once the app falls back", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      await register(db);
      const notification = await notify(db, id);
      const [first] = await claim(db);
      await finish(db, first, "retry");
      await db.query("update public.ios_push_deliveries set next_at = now()");
      await heartbeat(db, []);
      expect(await claim(db, [])).toEqual([]);
      expect(await claim(db, ["production"])).toEqual([]);
      const [retry] = await claim(db, ["development"]);
      expect(retry).toMatchObject({ notification_id: notification, attempt: 2 });
      expect(await register(db)).toBeNull();
      await finish(db, retry, "invalid");
      await notify(db, id);
      await heartbeat(db);
      expect(await claim(db)).toEqual([]);
      expect(await register(db)).not.toBe(first.binding_id);
      expect(await claim(db)).toEqual([]);
    });
  });

  it("retires an offline logout during an outage only for a matching installation and token", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      const initial = await register(db);
      await heartbeat(db, []);
      expect(await register(db, { user: charlie, token: "cd".repeat(32) })).toBeNull();
      expect(await register(db, { user: charlie, installation: randomUUID() })).toBeNull();
      expect(await register(db, { user: charlie, environment: "production" })).toBeNull();
      await notify(db, id);
      expect((await claim(db)).map((r) => r.binding_id)).toEqual([initial]);
      expect(await register(db, { user: charlie })).toBeNull();
      await heartbeat(db);
      await notify(db, id);
      expect(await claim(db)).toEqual([]);
    });
  });

  it("keeps the binding for subscription changes without backfilling disabled kinds", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      const binding = await register(db);
      await notify(db, id);
      expect(await register(db, { kinds: [] })).toBe(binding);
      expect(await claim(db)).toEqual([]);
      await notify(db, id);
      expect(await register(db)).toBe(binding);
      const latest = await notify(db, id);
      const rows = await claim(db);
      expect(rows.map((r) => r.notification_id)).toEqual([latest]);
    });
  });

  it("delivers a notice about a tracked project, which has no task, with the project to open (0195)", async () => {
    await withRollback(async (db) => {
      await task(db);
      await heartbeat(db);
      await register(db, { kinds: ["project_milestone_added"] });
      const project = await db.query<{ id: string }>(
        "insert into public.projects (workspace_id, name, color) values ($1, 'North', '#94a3b8') returning id",
        [workspace],
      );
      await db.query(`
        insert into public.user_notifications
          (recipient_user_id, workspace_id, type, project_id, project_name_snapshot, task_title_snapshot,
           task_start_date_snapshot, created_at)
        values ($1, $2, 'project_milestone_added', $3, 'North', 'Handover', '2026-12-17', clock_timestamp()),
               ($1, $2, 'project_note_added', $3, 'North', '', null, clock_timestamp())
      `, [bob, workspace, project.rows[0].id]);
      const rows = await claim(db);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        kind: "project_milestone_added", task_id: null, project_id: project.rows[0].id,
        project_name: "North", title: "Handover",
      });
      // A task notice whose task is gone still goes nowhere.
      await register(db);
      await notify(db, null);
      expect(await claim(db)).toEqual([]);
    });
  });

  it("delivers reminders to subscribed devices and caps a worker batch at 200", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      await register(db, { kinds: ["task_reminder"] });
      await db.query(`
        insert into public.user_notifications (recipient_user_id, workspace_id, task_id, type, created_at)
        select $1, $2, $3, 'task_reminder', clock_timestamp() from generate_series(1, 201)
      `, [bob, workspace, id]);
      const first = await claim(db, environments, 1000);
      expect(first).toHaveLength(200);
      const next = await claim(db, environments, 1000);
      expect(next).toHaveLength(1);
      expect(next[0].kind).toBe("task_reminder");
      expect(new Set([...first, ...next].map((r) => r.notification_id)).size).toBe(201);
    });
  });

  it("keeps the same binding on refresh, filters events and leaves browser delivery independent", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      await notify(db, id); // before the user granted permission
      const opts = { kinds: ["comment_mention", "task_updated"] };
      const binding = await register(db, opts);
      const mention = await notify(db, id, "comment_mention");
      await notify(db, id, "task_reminder");
      expect(await register(db, { kinds: [...opts.kinds].reverse(), language: "de", token: token.toUpperCase() }))
        .toBe(binding);
      expect(await claim(db, ["production"])).toEqual([]);
      expect(await claim(db, [])).toEqual([]);
      expect(await claim(db, environments, 0)).toEqual([]);
      const [delivery] = await claim(db);
      expect(delivery).toMatchObject({
        notification_id: mention, binding_id: binding, environment: "development", token, language: "de",
        kind: "comment_mention", task_id: id, workspace_id: workspace, badge: 3, attempt: 1,
        // 0195: what the alert text is built from.
        title: "Test task", actor_name: null, preview: null, project_id: null, project_name: null,
      });
      expect(await claim(db)).toEqual([]);
      await finish(db, delivery, "sent");
      const update = await notify(db, id, "task_updated");
      const web = await rpc<{ id: string }>(db, "select id from public.claim_push_notifications(100)", []);
      expect(web.map((r) => r.id)).toEqual(expect.arrayContaining([mention, update]));
      expect((await claim(db)).map((r) => r.notification_id)).toEqual([update]);
    });
  });

  it("rotates identity on token, account and installation changes, isolating late logout and invalid reports", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      const old = await register(db);
      expect(await register(db, { user: charlie, token: "cd".repeat(32) })).toBeNull();
      expect(await register(db, { user: charlie, environment: "production" })).toBeNull();
      await notify(db, id);
      const [leased] = await claim(db);
      expect(leased.binding_id).toBe(old);
      const rotated = await register(db, { token: "cd".repeat(32) });
      expect(rotated).not.toBe(old);
      const changed = await register(db, { user: charlie, token: "cd".repeat(32) });
      expect(changed).not.toBe(rotated);
      await rpc(db, "select public.unregister_ios_push($1)", [installation], bob);
      await finish(db, leased, "invalid");
      await notify(db, id, "task_updated", charlie);
      expect((await claim(db)).map((r) => r.binding_id)).toEqual([changed]);
      const next = randomUUID();
      const owner = await register(db, { installation: next, token: "cd".repeat(32) });
      expect(owner).toBeTruthy();
      expect(owner).not.toBe(changed);
      expect(await claim(db)).toEqual([]);
      expect((await db.query("select 1 from public.ios_push_devices")).rowCount).toBe(1);
      await rpc(db, "select public.unregister_ios_push($1)", [next], bob);
      await notify(db, id);
      expect(await claim(db)).toEqual([]);
    });
  });

  it("only delivers fresh unread tasks to current active members and prunes expired bindings", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      await register(db);
      await register(db, { user: alice, token: "ac".repeat(32), installation: randomUUID() });
      await db.query("update public.ios_push_devices set registered_at = now() - interval '2 hours'");
      const old = await notify(db, id);
      const read = await notify(db, id);
      const deleted = await notify(db, id);
      await db.query("update public.user_notifications set created_at = now() - interval '61 minutes' where id = $1", [old]);
      await db.query("update public.user_notifications set read_at = now() where id = $1", [read]);
      await db.query("update public.user_notifications set deleted_at = now() where id = $1", [deleted]);
      await notify(db, null);
      await notify(db, id, "task_updated", alice); // not a member of this workspace
      expect(await claim(db)).toEqual([]);
      await notify(db, id);
      await db.query("update public.profiles set status = 'PENDING_DELETION' where id = $1", [bob]);
      expect(await claim(db)).toEqual([]);
      await db.query("update public.profiles set status = 'ACTIVE' where id = $1", [bob]);
      await db.query("update public.ios_push_devices set refreshed_at = now() - interval '31 days'");
      expect(await claim(db)).toEqual([]);
      await heartbeat(db);
      expect((await db.query("select 1 from public.ios_push_devices")).rowCount).toBe(0);
    });
  });

  it("leases per device, rejects stale attempts and prunes only a currently invalid device", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      await register(db);
      await register(db, { token: "ca".repeat(32), installation: randomUUID(), environment: "production" });
      await notify(db, id);
      const [first] = await claim(db, environments, 1);
      const [other] = await claim(db);
      expect(other.binding_id).not.toBe(first.binding_id);
      expect(other.notification_id).toBe(first.notification_id);
      expect(await claim(db)).toEqual([]);
      await finish(db, other, "drop");
      await db.query("update public.ios_push_deliveries set next_at = now() where in_flight");
      await finish(db, first, "invalid");
      const [second] = await claim(db);
      expect(second.attempt).toBe(2);
      await finish(db, first, "invalid");
      expect((await db.query("select 1 from public.ios_push_devices where binding_id = $1",
        [first.binding_id])).rowCount).toBe(1);
      await finish(db, second, "invalid");
      await notify(db, id);
      expect((await claim(db)).map((r) => r.binding_id)).toEqual([other.binding_id]);
    });
  });

  it("bounds retry attempts and rechecks whether the recipient has read the item", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      await register(db);
      await notify(db, id);
      for (let attempt = 1; attempt <= 5; attempt++) {
        const [delivery] = await claim(db);
        expect(delivery.attempt).toBe(attempt);
        await finish(db, delivery, "retry");
        await finish(db, delivery, "invalid"); // a duplicate callback cannot remove the device
        expect(await claim(db)).toEqual([]);
        await db.query("update public.ios_push_deliveries set next_at = now()");
      }
      expect(await claim(db)).toEqual([]);
      const read = await notify(db, id);
      const [pending] = await claim(db);
      await finish(db, pending, "retry");
      await db.query("update public.user_notifications set read_at = now() where id = $1", [read]);
      await db.query("update public.ios_push_deliveries set next_at = now()");
      expect(await claim(db)).toEqual([]);
      await db.query("update public.ios_push_deliveries set expires_at = now()");
      await heartbeat(db);
      expect((await db.query("select 1 from public.ios_push_deliveries")).rowCount).toBe(0);
    });
  });

  it("stops a device once its sign-in is over, and only that device (0200)", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      const session = await signIn(db);
      const other = await signIn(db);
      const ended = await register(db, { session });
      const signedIn = await register(db, { session: other, token: "cd".repeat(32), installation: randomUUID() });
      const unknown = await register(db, { token: "ef".repeat(32), installation: randomUUID() });
      expect(await savedSession(db, ended)).toEqual([session]);
      expect(await savedSession(db, unknown)).toEqual([null]);

      await notify(db, id);
      const before = await claim(db);
      expect(before.map((r) => r.binding_id).sort()).toEqual([ended, signedIn, unknown].sort());
      for (const delivery of before) await finish(db, delivery, "retry");
      await db.query("update public.ios_push_deliveries set next_at = now()");

      await signOut(db, session);
      await notify(db, id);
      const after = await claim(db);
      expect(after).toHaveLength(4); // a retry and a new event for each device still signed in
      expect(new Set(after.map((r) => r.binding_id))).toEqual(new Set([signedIn, unknown]));

      await heartbeat(db);
      expect(await savedSession(db, ended)).toEqual([]);
      expect(await savedSession(db, signedIn)).toEqual([other]);
      expect(await savedSession(db, unknown)).toEqual([null]);
    });
  });

  it("follows the newest sign-in on every way a phone registers again (0200)", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      const first = await signIn(db);
      const binding = await register(db, { session: first });
      await signOut(db, first);
      const second = await signIn(db);
      expect(await register(db, { session: second })).toBe(binding);
      expect(await savedSession(db, binding)).toEqual([second]);
      await notify(db, id);
      expect((await claim(db)).map((r) => r.binding_id)).toEqual([binding]);

      const third = await signIn(db);
      const rotated = await register(db, { session: third, token: "cd".repeat(32) });
      expect(rotated).not.toBe(binding);
      expect(await savedSession(db, rotated)).toEqual([third]);

      const fourth = await signIn(db, charlie);
      const taken = await register(db, { user: charlie, session: fourth, token: "cd".repeat(32) });
      expect(await savedSession(db, taken)).toEqual([fourth]);
    });
  });

  it("does not bind a phone again to a sign-in that is over (0200)", async () => {
    await withRollback(async (db) => {
      await task(db);
      await heartbeat(db);
      const ended = await signIn(db);
      const binding = await register(db, { session: ended });
      expect(binding).not.toBeNull();
      await signOut(db, ended);

      // The token still works for a while after the sign-out.
      expect(await register(db, { session: ended })).toBeNull();
      expect(await savedSession(db, binding)).toEqual([]);
      expect(await register(db, { session: await signIn(db, charlie) })).toBeNull();

      expect(await register(db, { session: await signIn(db) })).not.toBeNull();
    });
  });

  it("registers and delivers as before when the token does not name a session (0200)", async () => {
    await withRollback(async (db) => {
      const id = await task(db);
      await heartbeat(db);
      const known = await signIn(db);
      const binding = await register(db, { session: known });
      for (const session of [undefined, null, "", "not-a-uuid", 7]) {
        expect(await register(db, { session })).toBe(binding);
        expect(await savedSession(db, binding)).toEqual([null]);
      }
      await signOut(db, known);
      await heartbeat(db);
      await notify(db, id);
      expect((await claim(db)).map((r) => r.binding_id)).toEqual([binding]);
    });
  });
});
