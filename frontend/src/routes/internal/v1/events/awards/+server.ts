import { createHash, timingSafeEqual } from "node:crypto";
import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

import { eventAwards } from "#lib/server/eventAwards.js";
import { sequoiaBackendInternalHeaders } from "#lib/server/sequoiaBackend.js";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export const GET: RequestHandler = async ({ request, fetch }) => {
  const expected = sequoiaBackendInternalHeaders()?.authorization;
  const supplied = request.headers.get("authorization");
  if (!expected || !supplied || !timingSafeEqual(digest(expected), digest(supplied))) {
    return new Response(null, { status: 401 });
  }
  const result = await eventAwards(fetch, new Date());
  if (!result) return new Response(null, { status: 503 });
  return json(result, { headers: { "cache-control": "no-store" } });
};
