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

const { bob, charlie } = TEST_USER_IDS;
const workspace = TEST_WORKSPACE_IDS.bobShared;

// What the web editor stores for a mention: a tag, then a non-breaking space.
const mention = '<span class="comment-mention" data-mention-name="Charlie">@Charlie</span>&nbsp;';

async function createTask(db: PoolClient): Promise<string> {
  await loadFixture(db, "account-deletion.sql");
  const { rows } = await db.query<{ id: string }>(`
    with st as (
      insert into public.statuses (workspace_id, name, color) values ($1, 'Open', '#94a3b8') returning id
    ), ty as (
      insert into public.task_types (workspace_id, name) values ($1, 'Task') returning id
    )
    insert into public.tasks (workspace_id, title, start_date, end_date, status_id, type_id)
    select $1, 'Facade', current_date, current_date, st.id, ty.id from st, ty returning id
  `, [workspace]);
  return rows[0].id;
}

/** Bob writes a comment that mentions Charlie; returns the text Charlie gets. */
async function previewOf(db: PoolClient, taskId: string, content: string): Promise<string> {
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [bob]);
  await db.query("set local role authenticated");
  const comment = await db.query<{ id: string }>(`
    insert into public.task_comments
      (workspace_id, task_id, author_id, author_display_name_snapshot, content, mentioned_user_ids)
    values ($1, $2, $3, 'Bob Fixture', $4, array[$5::uuid]) returning id
  `, [workspace, taskId, bob, content, charlie]);
  await db.query("reset role");
  const { rows } = await db.query<{ comment_preview: string }>(
    `select comment_preview from public.user_notifications
      where comment_id = $1 and recipient_user_id = $2 and type = 'comment_mention'`,
    [comment.rows[0].id, charlie],
  );
  expect(rows).toHaveLength(1);
  return rows[0].comment_preview;
}

describe("the text of a mention notification (0199)", () => {
  beforeAll(async () => {
    const client = await getTestPool().connect();
    try {
      await assertCoreSchemaReady(client);
    } finally {
      client.release();
    }
  });

  afterAll(closeTestPool);

  it.each([
    ["the space the editor puts after a name", `${mention}look at this`, "@Charlie look at this"],
    ["ampersands and angle brackets", `${mention}A &amp; B, x &lt; 5 &gt; 3`, "@Charlie A & B, x < 5 > 3"],
    ["quotes", `${mention}&quot;north&quot; &#39;south&#39;`, "@Charlie \"north\" 'south'"],
    ["code the author typed as text", `${mention}write &amp;nbsp; or &amp;lt;b&amp;gt;`, "@Charlie write &nbsp; or &lt;b&gt;"],
    ["lines", `${mention}first<br>second<div>third</div><ul><li>one</li><li>two</li></ul>`, "@Charlie first second third one two"],
    ["words with inline formatting", `${mention}un<b>break</b>able`, "@Charlie unbreakable"],
    ["repeated and raw non-breaking spaces", `${mention}&nbsp;&nbsp; a \u00a0 b\n c&nbsp;`, "@Charlie a b c"],
    ["plain text with a loose bracket", "@Charlie x < 5 & y > 3", "@Charlie x < 5 & y > 3"],
  ])("reads like the comment itself: %s", async (_case, content, expected) => {
    await withRollback(async (db) => {
      expect(await previewOf(db, await createTask(db), content)).toBe(expected);
    });
  });

  it("cuts the decoded text at 150 characters, never inside a character code", async () => {
    await withRollback(async (db) => {
      const taskId = await createTask(db);
      const preview = await previewOf(db, taskId, `${mention}${"&amp;".repeat(200)}`);
      expect(preview).toBe(`@Charlie ${"&".repeat(141)}`);
    });
  });

  it("keeps both functions closed to clients", async () => {
    await withRollback(async (db) => {
      const { rows } = await db.query<{ name: string; open: boolean }>(`
        select p.proname as name, r.role as client, has_function_privilege(r.role, p.oid, 'EXECUTE') as open
          from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.pronamespace = 'public'::regnamespace
           and p.proname in ('notify_comment_mention', 'comment_preview_text')
      `);
      expect(rows).toHaveLength(4);
      expect(rows.filter((row) => row.open)).toEqual([]);
    });
  });
});
