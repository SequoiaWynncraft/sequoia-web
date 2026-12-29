import { SEQUOIA_BACKEND_INTERNAL_TOKEN, SEQUOIA_WEB_DB_URL, TURSO_DATABASE_URL } from "$app/env/private";
import type { RequestHandler } from "./$types";

import { database } from "#lib/server/db.js";
import { serverIsRetiring } from "../../../retirement.js";

async function trackersReady(): Promise<boolean> {
  const db = await database();
  if (!SEQUOIA_WEB_DB_URL && !TURSO_DATABASE_URL && !SEQUOIA_BACKEND_INTERNAL_TOKEN) {
    const { rows } = await db.execute("SELECT 1 FROM sqlite_schema WHERE name = 'guild_events'");
    if (!rows.length) return true;
  }
  const { rows } = await db.execute(`
    SELECT (SELECT count(*) FROM raid_events) >= 14
       AND count(*) = 98 AND sum(r.raids) = 6280 AS ready
    FROM raid_results r JOIN raid_events e ON e.id = r.event_id
    WHERE e.finished = 1
  `);
  return rows[0].ready === 1;
}

export const GET: RequestHandler = async () => {
  const retiring = serverIsRetiring();
  const ready = !retiring && await trackersReady().catch(() => false);
  return new Response(retiring ? "retiring" : ready ? "ok" : "missing tracker import", {
    status: ready ? 200 : 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  });
};
