import { createClient } from "@libsql/client";
import { afterAll, expect, it, vi } from "vitest";

import { trackerSchema } from "#lib/server/trackerSchema.js";
import { GET } from "./+server";

vi.mock("$app/env/private", () => ({ SEQUOIA_WEB_DB_URL: "file:site.db" }));
const db = createClient({ url: ":memory:" });
vi.mock("#lib/server/db.js", () => ({ database: async () => db }));
afterAll(() => db.close());

it("keeps a configured site unhealthy until its trackers and final board exist", async () => {
  const status = async () => (await GET({} as never)).status;
  await db.execute("CREATE TABLE guild_events (slug TEXT PRIMARY KEY)");
  expect(await status()).toBe(503);
  await db.executeMultiple(trackerSchema);
  expect(await status()).toBe(503);
  await db.executeMultiple(`
    WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<14)
    INSERT INTO raid_events SELECT i, i, i, 'start', 'end', CASE WHEN i=1 THEN 'api' ELSE 'mod' END, NULL, 'created', i=1 FROM n;
  `);
  expect(await status()).toBe(503);
  await db.executeMultiple(`
    WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<98)
    INSERT INTO raid_results SELECT '1', i, i, i, 'captain', 64+(i<=8) FROM n;
  `);
  expect(await status()).toBe(200);
});
