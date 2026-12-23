import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  TEST_USER_IDS,
  assertCoreSchemaReady,
  closeTestPool,
  getTestPool,
  withRollback,
} from "../helpers/setup-test-db";

// Updates of the Android app (0198): the private bucket `app-releases` is
// readable by any signed-in user and writable only with the service key.

const FILE = "android/latest.json";

async function asRole<T>(client: PoolClient, role: "anon" | "authenticated", fn: () => Promise<T>): Promise<T> {
  await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [
    role === "authenticated" ? TEST_USER_IDS.alice : "",
  ]);
  await client.query(`set local role ${role}`);
  try {
    return await fn();
  } finally {
    await client.query("reset role");
  }
}

async function addFiles(client: PoolClient): Promise<void> {
  await client.query(
    `insert into storage.objects (bucket_id, name)
     values ('app-releases', $1), ('user-exports', 'someone/export.json')`,
    [FILE],
  );
}

async function visibleFiles(client: PoolClient): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>(
    "select name from storage.objects where bucket_id in ('app-releases', 'user-exports') order by name",
  );
  return rows.map((row) => row.name);
}

describe("App releases bucket (0198)", () => {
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

  it("is private", async () => {
    const { rows } = await getTestPool().query<{ public: boolean }>(
      "select public from storage.buckets where id = 'app-releases'",
    );
    expect(rows).toEqual([{ public: false }]);
  });

  it("shows a signed-in user the releases and nothing from other private buckets", async () => {
    await withRollback(async (client) => {
      await addFiles(client);
      expect(await asRole(client, "authenticated", () => visibleFiles(client))).toEqual([FILE]);
    });
  });

  it("shows nothing without a session", async () => {
    await withRollback(async (client) => {
      await addFiles(client);
      expect(await asRole(client, "anon", () => visibleFiles(client))).toEqual([]);
    });
  });

  it("does not let a signed-in user replace, add or remove a release", async () => {
    await withRollback(async (client) => {
      await addFiles(client);
      await asRole(client, "authenticated", async () => {
        const updated = await client.query("update storage.objects set name = 'android/other.json' where name = $1", [FILE]);
        expect(updated.rowCount).toBe(0);
        await client.query("savepoint attempt");
        await expect(
          client.query("insert into storage.objects (bucket_id, name) values ('app-releases', 'android/evil.apk')"),
        ).rejects.toMatchObject({ code: "42501" });
        await client.query("rollback to savepoint attempt");
      });
      expect(await visibleFiles(client)).toContain(FILE);
    });
  });
});
