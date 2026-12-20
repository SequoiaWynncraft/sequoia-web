import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

import { activeEvents } from "#lib/server/activeEvents.js";
import { loadViewer } from "#lib/server/viewerSession.js";

export const GET: RequestHandler = async ({ request, cookies, fetch }) => {
  const bearer = request.headers.get("authorization")?.match(/^Bearer +([^\s]+)$/i)?.[1];
  const viewer = await loadViewer(bearer ?? cookies.get("seq_session"), fetch);
  return json(await activeEvents(fetch, viewer, new Date()), {
    headers: { "cache-control": "private, no-store" },
  });
};
