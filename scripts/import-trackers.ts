import { Database } from "bun:sqlite";
import { SQL } from "bun";
import { strictEqual } from "node:assert";
import { existsSync } from "node:fs";
import { link, unlink } from "node:fs/promises";

import { trackerSchema } from "../frontend/src/lib/server/trackerSchema";

const [source, destination] = Bun.argv.slice(2);
const url = Bun.env.TRACKER_DATABASE_URL;
const origin = Bun.env.SEQUOIA_BACKEND_URL;
const token = Bun.env.SEQUOIA_BACKEND_INTERNAL_TOKEN;
if (!url || !origin || !token || !source || !destination) {
  throw new Error("Set TRACKER_DATABASE_URL, SEQUOIA_BACKEND_URL and SEQUOIA_BACKEND_INTERNAL_TOKEN and pass the source and output files");
}

if (existsSync(destination)) throw new Error("Output already exists. Choose a new path.");
if (process.getuid?.() !== 10001 || process.getgid?.() !== 10001) {
  throw new Error("Run the importer as the website user 10001:10001");
}
process.umask(0o077);

type EventRow = {
  id: string;
  slug: string;
  name: string;
  tracking: string;
  raid: string | null;
  starts_at: string;
  ends_at: string;
  created_at: string;
};

async function contributions(event: EventRow) {
  const wars = event.tracking === "wars";
  const path = wars ? "/internal/war-points/leaderboard" : "/internal/mod-raids/leaderboard";
  const target = new URL(path, origin);
  target.searchParams.set("from", event.starts_at);
  target.searchParams.set("to", event.ends_at);
  if (event.raid) target.searchParams.set("raid", event.raid);
  const response = await fetch(target, {
    headers: { authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error(`${event.tracking} board returned ${response.status}`);
  const { entries } = await response.json();
  if (!Array.isArray(entries)) throw new Error("Missing leaderboard entries");
  return entries.map((row) => {
    const score = wars ? row.war_points : row.raids;
    if (!Number.isFinite(score) || typeof row.username !== "string") throw new Error("Invalid score row");
    return [row.player_uuid, row.username, score, row.unavailable_war_count ?? 0];
  });
}

function hash(rows: unknown[]) {
  return new Bun.CryptoHasher("sha256").update(JSON.stringify(rows)).digest("hex");
}

const pg = new SQL(url);
const { events, board } = await pg.begin("ISOLATION LEVEL REPEATABLE READ READ ONLY", async (tx) => {
  await tx`SET LOCAL TIME ZONE 'UTC'`;
  const events: EventRow[] = await tx`
    SELECT id, slug, name, to_char(starts_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS starts_at,
           to_char(ends_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS ends_at, tracking, raid,
           to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at
    FROM raid_events ORDER BY starts_at DESC, id
  `;
  if (events.length < 14) throw new Error("Missing historical trackers");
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

function copySite(path: string) {
  const old = new Database(source, { readonly: true });
  old.query("VACUUM INTO ?").run(path);
  old.close();
  const db = new Database(path);
  db.transaction(() => {
    db.exec(trackerSchema);
    const event = db.prepare("INSERT INTO raid_events VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    const result = db.prepare("INSERT INTO raid_results VALUES (?, ?, ?, ?, ?, ?)");
    for (const e of events) {
      const finished = e.tracking === "api";
      event.run(e.id, e.slug, e.name, e.starts_at, e.ends_at, e.tracking, e.raid, e.created_at, Number(finished));
      if (finished) {
        board.forEach((row, i) => result.run(e.id, i + 1, row.player_uuid, row.username, row.rank, row.raids));
      }
    }
  })();
  db.close();
}

async function verify(path: string) {
  const db = new Database(path, { readwrite: true });
  try {
    db.exec("BEGIN IMMEDIATE; ROLLBACK");
    strictEqual(db.query("PRAGMA integrity_check").values()[0][0], "ok");
    const copied = db.query<EventRow & { finished: number }, []>(
      "SELECT * FROM raid_events ORDER BY starts_at DESC, id",
    ).all();
    strictEqual(copied.length, events.length);
    for (const [i, event] of events.entries()) {
      const { finished, ...stored } = copied[i];
      strictEqual(Object.entries(stored).every(([key, value]) => event[key as keyof EventRow] === value), true);
      strictEqual(finished, Number(event.tracking === "api"));
      const previous = finished
        ? board.map((row) => [row.player_uuid, row.username, row.raids, row.rank])
        : await contributions(event);
      const current = finished
        ? db.query("SELECT player_uuid, username, raids, rank FROM raid_results WHERE event_id = ? ORDER BY place").values(stored.id)
        : await contributions(stored);
      const digest = hash(current);
      strictEqual(digest, hash(previous));
      const total = previous.reduce((sum, row) => sum + row[2], 0);
      console.log(`${events.length - i} ${event.tracking} ${event.starts_at} rows=${current.length} total=${total} sha256=${digest}`);
    }
  } finally {
    db.close();
  }
}

function verifySite(path: string) {
  const db = new Database(source, { readonly: true });
  try {
    db.query("ATTACH DATABASE ? AS copy").run(path);
    db.transaction(() => {
      for (const table of ["guild_events", "guild_posts", "raffle_rolls"]) {
        const [changed] = db.query(`
          SELECT EXISTS (SELECT * FROM main.${table} EXCEPT SELECT * FROM copy.${table})
              OR EXISTS (SELECT * FROM copy.${table} EXCEPT SELECT * FROM main.${table})
        `).values()[0];
        if (changed) throw new Error(`${table} changed during import. Pause writes and use a new copy.`);
      }
    })();
  } finally {
    db.close();
  }
}

const staging = destination + "." + crypto.randomUUID();
try {
  copySite(staging);
  await verify(staging);
  verifySite(staging);
  await link(staging, destination);
} finally {
  if (existsSync(staging)) await unlink(staging);
}
console.log(`Verified ${events.length} trackers. Output size ${Bun.file(destination).size} bytes.`);
