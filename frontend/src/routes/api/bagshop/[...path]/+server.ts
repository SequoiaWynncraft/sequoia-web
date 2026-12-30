import type { RequestHandler } from "./$types";

import { proxyToBagshop } from "#lib/server/bagshop.js";

const handle: RequestHandler = async ({ params, request, cookies, fetch }) => {
  const hasBody = request.method === "POST" || request.method === "PATCH";
  return proxyToBagshop({
    method: request.method,
    path: params.path ?? "",
    token: cookies.get("seq_session"),
    body: hasBody ? await request.text() : undefined,
  }, fetch);
};

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
