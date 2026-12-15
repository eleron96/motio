import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  TEST_USER_IDS,
  TEST_WORKSPACE_IDS,
  assertCoreSchemaReady,
  closeTestPool,
  getTestPool,
  loadFixture,
  withRollback,
} from "../helpers/setup-test-db";

// 0195: a member who tracks a project hears when somebody else adds a
// milestone or a note to it, or changes its contacts (the project team or the
// contacts of the project's client). Adding a task notifies nobody this way.

const WORKSPACE_ID = TEST_WORKSPACE_IDS.bobShared; // Bob admin, Charlie admin
const { bob, charlie } = TEST_USER_IDS;

type Notice = {
  type: string;
  recipient_user_id: string;
  actor_user_id: string | null;
  project_id: string | null;
  project_name_snapshot: string | null;
  task_title_snapshot: string;
  task_start_date_snapshot: string | null;
};

async function actAs(client: PoolClient, userId: string): Promise<void> {
  await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
}

async function createProject(client: PoolClient, name: string, customerId: string | null = null) {
  const { rows } = await client.query<{ id: string }>(
    "insert into public.projects (workspace_id, name, color, customer_id) values ($1, $2, '#94a3b8', $3) returning id",
    [WORKSPACE_ID, name, customerId],
  );
  return rows[0].id;
}

async function track(client: PoolClient, projectId: string, userId: string) {
  await client.query(
    "insert into public.project_tracking (workspace_id, project_id, user_id) values ($1, $2, $3)",
    [WORKSPACE_ID, projectId, userId],
  );
}

async function notices(client: PoolClient): Promise<Notice[]> {
  const { rows } = await client.query<Notice>(
    `select type, recipient_user_id, actor_user_id, project_id, project_name_snapshot,
            task_title_snapshot, task_start_date_snapshot::text
     from public.user_notifications
     where workspace_id = $1 and type like 'project\\_%'
     order by created_at, id`,
    [WORKSPACE_ID],
  );
  return rows;
}

async function addTeamMember(client: PoolClient, projectId: string, name: string) {
  const { rows } = await client.query<{ id: string }>(
    "insert into public.project_members (workspace_id, project_id, external_name) values ($1, $2, $3) returning id",
    [WORKSPACE_ID, projectId, name],
  );
  return rows[0].id;
}

describe("notifications for tracked projects (0195)", () => {
  beforeAll(async () => {
    const client = await getTestPool().connect();
    try {
      await assertCoreSchemaReady(client);
      const { rows } = await client.query<{ present: boolean }>(
        "select to_regprocedure('public.notify_project_trackers(uuid, uuid[], text, text, date, interval)') is not null as present",
      );
      if (!rows[0]?.present) throw new Error("0195 not applied: notify_project_trackers is missing");
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it("tells a tracker about a new milestone, with its date and title, but not its author", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      const projectId = await createProject(client, "North");
      await track(client, projectId, charlie);
      await track(client, projectId, bob);
      await actAs(client, bob);

      await client.query(
        "insert into public.milestones (workspace_id, project_id, date, title) values ($1, $2, '2026-12-17', 'Handover')",
        [WORKSPACE_ID, projectId],
      );

      expect(await notices(client)).toEqual([{
        type: "project_milestone_added",
        recipient_user_id: charlie,
        actor_user_id: bob,
        project_id: projectId,
        project_name_snapshot: "North",
        task_title_snapshot: "Handover",
        task_start_date_snapshot: "2026-12-17",
      }]);
    });
  });

  it("tells a tracker when a milestone moves to another date, once per run of moves, and not when it is renamed (0196)", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      const projectId = await createProject(client, "North");
      await track(client, projectId, charlie);
      const milestone = await client.query<{ id: string }>(
        "insert into public.milestones (workspace_id, project_id, date, title) values ($1, $2, '2026-12-17', 'Handover') returning id",
        [WORKSPACE_ID, projectId],
      );
      const other = await client.query<{ id: string }>(
        "insert into public.milestones (workspace_id, project_id, date, title) values ($1, $2, '2026-12-01', 'Survey') returning id",
        [WORKSPACE_ID, projectId],
      );
      await actAs(client, bob);
      const moved = async () => (await notices(client)).filter((n) => n.type === "project_milestone_moved");

      await client.query("update public.milestones set title = 'Handover' where id = $1", [milestone.rows[0].id]);
      await client.query("update public.milestones set title = 'Handover' , date = date where id = $1", [milestone.rows[0].id]);
      expect(await moved()).toEqual([]);

      await client.query("update public.milestones set date = '2026-12-18' where id = $1", [milestone.rows[0].id]);
      await client.query("update public.milestones set date = '2026-12-20' where id = $1", [milestone.rows[0].id]);
      expect(await moved()).toEqual([expect.objectContaining({
        recipient_user_id: charlie, actor_user_id: bob, project_id: projectId,
        task_title_snapshot: "Handover", task_start_date_snapshot: "2026-12-20",
      })]);

      // Another milestone of the same project is its own news.
      await client.query("update public.milestones set date = '2026-12-02' where id = $1", [other.rows[0].id]);
      expect((await moved()).map((n) => n.task_title_snapshot).sort()).toEqual(["Handover", "Survey"]);

      // Once read, the next move is announced again.
      await client.query("update public.user_notifications set read_at = now() where workspace_id = $1", [WORKSPACE_ID]);
      await client.query("update public.milestones set date = '2026-12-22' where id = $1", [milestone.rows[0].id]);
      expect(await moved()).toHaveLength(3);
    });
  });

  it("stays silent for people who do not track the project, for sample data and for new tasks", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      const untracked = await createProject(client, "Untracked");
      const tracked = await createProject(client, "Tracked");
      await track(client, tracked, charlie);
      await actAs(client, bob);

      await client.query(
        "insert into public.milestones (workspace_id, project_id, date, title) values ($1, $2, '2026-12-17', 'Nobody listens')",
        [WORKSPACE_ID, untracked],
      );
      await client.query(
        "insert into public.milestones (workspace_id, project_id, date, title, is_sample) values ($1, $2, '2026-12-17', 'Example', true)",
        [WORKSPACE_ID, tracked],
      );
      const status = await client.query<{ id: string }>(
        "insert into public.statuses (workspace_id, name, color) values ($1, 'Open', '#94a3b8') returning id",
        [WORKSPACE_ID],
      );
      const type = await client.query<{ id: string }>(
        "insert into public.task_types (workspace_id, name) values ($1, 'Task') returning id",
        [WORKSPACE_ID],
      );
      await client.query(
        `insert into public.tasks (workspace_id, project_id, title, start_date, end_date, status_id, type_id)
         values ($1, $2, 'A new task', current_date, current_date, $3, $4)`,
        [WORKSPACE_ID, tracked, status.rows[0].id, type.rows[0].id],
      );

      expect(await notices(client)).toEqual([]);
    });
  });

  it("tells a tracker about every new note", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      const projectId = await createProject(client, "North");
      await track(client, projectId, charlie);
      await actAs(client, bob);

      for (const content of ["First", "Second"]) {
        await client.query(
          `insert into public.project_activity (workspace_id, project_id, author_id, author_display_name, content)
           values ($1, $2, $3, 'Bob', $4)`,
          [WORKSPACE_ID, projectId, bob, content],
        );
      }

      expect((await notices(client)).map((n) => n.type)).toEqual(["project_note_added", "project_note_added"]);
    });
  });

  it("folds a run of team edits into one notice until it is read, and ignores reordering", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      const projectId = await createProject(client, "North");
      await track(client, projectId, charlie);
      await actAs(client, bob);

      const memberId = await addTeamMember(client, projectId, "Contractor");
      await addTeamMember(client, projectId, "Surveyor");
      await client.query("update public.project_members set role = 'Lead' where id = $1", [memberId]);
      expect((await notices(client)).map((n) => n.type)).toEqual(["project_contacts_changed"]);

      await client.query("update public.user_notifications set read_at = now() where workspace_id = $1", [WORKSPACE_ID]);
      await client.query("update public.project_members set position = 5 where id = $1", [memberId]);
      expect(await notices(client)).toHaveLength(1);

      await client.query("delete from public.project_members where id = $1", [memberId]);
      expect(await notices(client)).toHaveLength(2);
    });
  });

  it("sends one notice per person when a client's contact changes, whatever number of that client's projects they track", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      const customer = await client.query<{ id: string }>(
        "insert into public.customers (workspace_id, name) values ($1, 'Client') returning id",
        [WORKSPACE_ID],
      );
      const customerId = customer.rows[0].id;
      const alpha = await createProject(client, "Alpha", customerId);
      const beta = await createProject(client, "Beta", customerId);
      await createProject(client, "Other client's project");
      await track(client, beta, charlie);
      await track(client, alpha, charlie);
      await actAs(client, bob);

      await client.query(
        "insert into public.customer_contacts (workspace_id, customer_id, name) values ($1, $2, 'Anna')",
        [WORKSPACE_ID, customerId],
      );
      // A contact that belongs to no client concerns no project.
      await client.query(
        "insert into public.customer_contacts (workspace_id, customer_id, name) values ($1, null, 'Standalone')",
        [WORKSPACE_ID],
      );

      const rows = await notices(client);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        type: "project_contacts_changed", recipient_user_id: charlie, project_id: alpha, project_name_snapshot: "Alpha",
      });
    });
  });

  it("shows the project in the bell and hands it to the push sender", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      const projectId = await createProject(client, "North");
      await track(client, projectId, charlie);
      await actAs(client, bob);
      await client.query(
        "insert into public.milestones (workspace_id, project_id, date, title) values ($1, $2, '2026-12-17', 'Handover')",
        [WORKSPACE_ID, projectId],
      );
      await client.query("update public.projects set name = 'North 2' where id = $1", [projectId]);

      await actAs(client, charlie);
      const inbox = await client.query<{ result: { notifications: Record<string, unknown>[] } }>(
        "select public.inbox_list(60, 80, 120, false) as result",
      );
      expect(inbox.rows[0].result.notifications.filter((n) => n.type === "project_milestone_added")).toEqual([
        expect.objectContaining({
          projectId, projectName: "North 2", projectExists: true,
          taskTitle: "Handover", taskStartDate: "2026-12-17", taskId: null, actorUserId: bob,
        }),
      ]);

      const claimed = await client.query<Record<string, unknown>>(
        "select type, project_id, project_name_snapshot from public.claim_push_notifications(100) where type like 'project%'",
      );
      expect(claimed.rows).toEqual([
        { type: "project_milestone_added", project_id: projectId, project_name_snapshot: "North" },
      ]);
    });
  });

  it("does not get in the way of deleting a project, and keeps the old notice readable", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      const projectId = await createProject(client, "North");
      await track(client, projectId, charlie);
      await actAs(client, bob);
      await addTeamMember(client, projectId, "Contractor");

      await client.query("delete from public.projects where id = $1", [projectId]);

      const rows = await notices(client);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ project_id: null, project_name_snapshot: "North" });
    });
  });
});
