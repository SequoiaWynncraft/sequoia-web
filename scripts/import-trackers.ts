import { Database } from "bun:sqlite";
import { SQL } from "bun";
import { strictEqual } from "node:assert";
import { existsSync } from "node:fs";

import { trackerSchema } from "../frontend/src/lib/server/trackerSchema";

const [source, destination] = Bun.argv.slice(2);
const url = Bun.env.TRACKER_DATABASE_URL;
if (!url || !source || !destination || existsSync(destination)) {
  throw new Error("Set TRACKER_DATABASE_URL and pass the website database and an unused output path");
}

const pg = new SQL(url);
const { events, board } = await pg.begin("ISOLATION LEVEL REPEATABLE READ READ ONLY", async (tx) => {
  await tx`SET LOCAL TIME ZONE 'UTC'`;
  const events = await tx`
    SELECT id, slug, name, to_char(starts_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS starts_at,
           to_char(ends_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS ends_at, tracking, raid,
           to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at
    FROM raid_events ORDER BY starts_at DESC, id
  `;
  const api = events.filter((event) => event.tracking === "api");
  strictEqual(api.length, 1);
  strictEqual(api[0].starts_at, "2026-07-04T00:00:00.000000Z");
  strictEqual(api[0].ends_at, "2026-07-18T00:00:00.000000Z");
  const board = await tx`
    SELECT d.player_uuid,
      COALESCE((SELECT username FROM member_raid_counters c WHERE c.player_uuid = d.player_uuid
                ORDER BY captured_at DESC LIMIT 1), max(d.username)) AS username,
      COALESCE((SELECT rank FROM member_raid_counters c WHERE c.player_uuid = d.player_uuid
                ORDER BY captured_at DESC LIMIT 1), max(d.rank)) AS rank,
      sum(d.raid_delta)::integer AS raids
    FROM member_raid_deltas d JOIN raid_events e
      ON e.id = ${api[0].id} AND d.observed_at >= e.starts_at AND d.observed_at <= e.ends_at
    GROUP BY d.player_uuid ORDER BY raids DESC, username ASC
  `;
  strictEqual(board.length, 98);
  strictEqual(board.reduce((sum, row) => sum + row.raids, 0), 6280);
  return { events, board };
});
await pg.close();

const old = new Database(source, { readonly: true });
old.query("VACUUM INTO ?").run(destination);
old.close();
const db = new Database(destination);
db.transaction(() => {
  db.exec(trackerSchema);
  const event = db.prepare("INSERT INTO raid_events VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  const result = db.prepare("INSERT INTO raid_results VALUES (?, ?, ?, ?, ?, ?)");
  for (const e of events) {
    const finished = e.tracking === "api";
    event.run(e.id, e.slug, e.name, e.starts_at, e.ends_at,
      e.tracking, e.raid, e.created_at, Number(finished));
    if (finished) {
      board.forEach((row, i) => result.run(e.id, i + 1, row.player_uuid, row.username, row.rank, row.raids));
    }
  }
  const stored = db.query("SELECT player_uuid, username, rank, raids FROM raid_results ORDER BY place").all();
  strictEqual(stored.length, board.length);
  strictEqual(stored.every((row, i) => Object.entries(row).every(([k, v]) => board[i][k] === v)), true);
  strictEqual(db.query("SELECT id FROM raid_events").all().length, events.length);
})();
db.close();
console.log(`Copied ${events.length} trackers and ${board.length} results. Output size ${Bun.file(destination).size} bytes.`);
