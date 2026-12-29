import type { Client } from "@libsql/client";

import { database } from "./db";
import type { RaidEvent, RaidLeaderboardEntry } from "./raidEventBoards";
import { trackerSchema } from "./trackerSchema";

let ready: Promise<Client> | undefined;

function trackers() {
  ready ??= database().then(async (db) => {
    await db.executeMultiple(trackerSchema);
    return db;
  }).catch((error: unknown) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

export async function listTrackers(): Promise<RaidEvent[]> {
  const db = await trackers();
  const { rows } = await db.execute(`
    SELECT id, slug, name, starts_at, ends_at, tracking, raid, finished
    FROM raid_events ORDER BY starts_at DESC
  `);
  return rows.map(({ id, slug, name, starts_at, ends_at, tracking, raid, finished }) => ({
    id: String(id), slug: String(slug), name: String(name),
    starts_at: String(starts_at), ends_at: String(ends_at),
    tracking: tracking as RaidEvent["tracking"], raid: raid as string | null, finished: finished === 1,
  }));
}

export async function finishedBoard(id: string): Promise<RaidLeaderboardEntry[]> {
  const db = await trackers();
  const { rows } = await db.execute({
    sql: "SELECT player_uuid, username, rank, raids FROM raid_results WHERE event_id = ? ORDER BY place",
    args: [id],
  });
  return rows.map(({ player_uuid, username, rank, raids }) => ({
    player_uuid: String(player_uuid), username: String(username), rank: String(rank), raids: Number(raids),
  }));
}

export async function saveTracker(event: RaidEvent, create: boolean) {
  const db = await trackers();
  const fields = [event.name, event.starts_at, event.ends_at, event.tracking, event.raid ?? null, event.id];
  if (create) {
    await db.execute({
      sql: `INSERT INTO raid_events (name, starts_at, ends_at, tracking, raid, id, slug, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [...fields, event.slug, new Date().toISOString()],
    });
    return;
  }
  const { rowsAffected } = await db.execute({
    sql: `UPDATE raid_events SET name = ?, starts_at = ?, ends_at = ?, tracking = ?, raid = ?
          WHERE id = ? AND (tracking = 'wars') = (? = 'wars') AND finished = 0`,
    args: [...fields, event.tracking],
  });
  if (!rowsAffected) return "Choose an existing, unfinished tracker with the same scoring unit.";
}
