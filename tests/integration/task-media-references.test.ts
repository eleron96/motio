import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkTaskMediaUnused } from "../../infra/supabase/functions/_shared/taskMediaReferences";
import {
  TEST_USER_IDS,
  TEST_WORKSPACE_IDS,
  assertCoreSchemaReady,
  closeTestPool,
  getTestPool,
  loadFixture,
  withRollback,
} from "../helpers/setup-test-db";

// Before `task-media` deletes a file it asks the database whether anything still
// shows the picture. The real check runs here as service_role, its lookups
// written out as the SQL PostgREST makes of them.

const MEDIA_ID = "33333333-3333-3333-3333-000000000001";
const OTHER_MEDIA_ID = "33333333-3333-3333-3333-000000000002";
const HOME = TEST_WORKSPACE_IDS.aliceSolo;
const ELSEWHERE = TEST_WORKSPACE_IDS.davidAlone;

type LookupResult = { data: unknown; error: { message: string } | null };

const picture = (mediaId: string) =>
  `<p>Crack</p><img src="https://app.example/functions/v1/task-media/${mediaId}?token=t" alt="Photo">`;

const asPostgrest = (client: PoolClient) => ({
  from: (table: string) => ({
    select: (columns: string) => {
      const conditions: string[] = [];
      const params: unknown[] = [];
      let rowLimit = "";
      const run = async (): Promise<LookupResult> => {
        try {
          const { rows } = await client.query(
            `select ${columns} from public.${table} where ${conditions.join(" and ")}${rowLimit}`,
            params,
          );
          return { data: rows, error: null };
        } catch (error) {
          return { data: null, error: { message: (error as Error).message } };
        }
      };
      const lookup = {
        like: (column: string, pattern: string) => {
          conditions.push(`${column} like $${params.push(pattern)}`);
          return lookup;
        },
        contains: (column: string, value: string) => {
          conditions.push(`${column} @> $${params.push(value)}::jsonb`);
          return lookup;
        },
        is: (column: string, _value: null) => {
          conditions.push(`${column} is null`);
          return lookup;
        },
        limit: (count: number) => {
          rowLimit = ` limit ${count}`;
          return lookup;
        },
        then: <A = LookupResult, B = never>(
          onFulfilled?: ((result: LookupResult) => A | PromiseLike<A>) | null,
          onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
        ) => run().then(onFulfilled, onRejected),
      };
      return lookup;
    },
  }),
});

async function check(client: PoolClient, mediaId = MEDIA_ID) {
  await client.query("set local role service_role");
  const result = await checkTaskMediaUnused(asPostgrest(client), mediaId);
  await client.query("reset role");
  return result;
}

async function insertRow(client: PoolClient, table: string, row: Record<string, unknown>): Promise<string> {
  const columns = Object.keys(row);
  const { rows } = await client.query<{ id: string }>(
    `insert into public.${table} (${columns.join(", ")})
     values (${columns.map((_, index) => `$${index + 1}`).join(", ")}) returning id`,
    Object.values(row),
  );
  return rows[0].id;
}

async function createTask(client: PoolClient, workspaceId: string, description: string | null = null): Promise<string> {
  const statusId = await insertRow(client, "statuses", { workspace_id: workspaceId, name: "Open", color: "#94a3b8" });
  const typeId = await insertRow(client, "task_types", { workspace_id: workspaceId, name: "Task" });
  return insertRow(client, "tasks", {
    workspace_id: workspaceId,
    title: "Fix the stairs",
    description,
    start_date: "2030-01-10",
    end_date: "2030-01-10",
    status_id: statusId,
    type_id: typeId,
  });
}

describe("Is a task picture still shown anywhere?", () => {
  beforeAll(async () => {
    const client = await getTestPool().connect();
    try {
      await assertCoreSchemaReady(client);
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it("no: nothing holds it, only another picture is around", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      await createTask(client, HOME, picture(OTHER_MEDIA_ID));

      expect(await check(client)).toEqual({ unused: true });
      expect(await check(client, OTHER_MEDIA_ID)).toEqual({ unused: false });
    });
  });

  it.each([
    ["the workspace it was uploaded to", HOME],
    ["another workspace the description was copied to", ELSEWHERE],
  ])("yes: a task description in %s", async (_where, workspaceId) => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      await createTask(client, workspaceId, picture(MEDIA_ID));

      expect(await check(client)).toEqual({ unused: false });
    });
  });

  it("yes: a subtask, found by the picture's id alone", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      await insertRow(client, "task_subtasks", {
        workspace_id: ELSEWHERE,
        task_id: await createTask(client, ELSEWHERE),
        title: "Photo of the crack",
        images: JSON.stringify([{ id: OTHER_MEDIA_ID, token: "a" }, { id: MEDIA_ID, token: "b" }]),
      });

      expect(await check(client)).toEqual({ unused: false });
    });
  });

  it("yes: a project note", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      await insertRow(client, "project_activity", {
        workspace_id: ELSEWHERE,
        project_id: await insertRow(client, "projects", { workspace_id: ELSEWHERE, name: "Stairs", color: "#94a3b8" }),
        author_display_name: "Anna",
        content: picture(MEDIA_ID),
      });

      expect(await check(client)).toEqual({ unused: false });
    });
  });

  it("a comment holds the picture until the comment is deleted", async () => {
    await withRollback(async (client) => {
      await loadFixture(client, "account-deletion.sql");
      const commentId = await insertRow(client, "task_comments", {
        workspace_id: ELSEWHERE,
        task_id: await createTask(client, ELSEWHERE),
        author_id: TEST_USER_IDS.david,
        author_display_name_snapshot: "Anna",
        content: picture(MEDIA_ID),
      });
      expect(await check(client)).toEqual({ unused: false });

      await client.query("update public.task_comments set deleted_at = now() where id = $1", [commentId]);
      expect(await check(client)).toEqual({ unused: true });
    });
  });

  it("a lookup the database refuses keeps the picture", async () => {
    await withRollback(async (client) => {
      // In a failed transaction Postgres refuses every statement that follows.
      await client.query("select 1 / 0").catch(() => undefined);

      expect(await checkTaskMediaUnused(asPostgrest(client), MEDIA_ID)).toEqual({
        unused: false,
        error: expect.stringContaining("current transaction is aborted"),
      });
    });
  });
});
