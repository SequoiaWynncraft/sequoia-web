import { SEQUOIA_DISCORD_MANAGEMENT_URL } from "$app/env/private";

// Keep this allowlist shared by the public page and the image request. The
// private listener also serves staff paths which must never be selectable here.
function segment(kind: string, name: string): string | null {
  if (kind === "players") {
    if (!/^(?:\w{1,16}|[\da-f]{32}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i.test(name)) return null;
  } else if (kind === "guilds") {
    if (!/^[\p{L}\p{N}][\p{L}\p{N} ._'-]{0,63}$/u.test(name) || name.toLowerCase() === "all") return null;
  } else return null;
  return `${kind}/${encodeURIComponent(name)}`;
}

/** Present in the initial document. Discord never runs the site's JavaScript. */
export function cardHead(url: URL): string {
  if (!SEQUOIA_DISCORD_MANAGEMENT_URL) return "";
  const parts = /^\/statistics\/global\/(players|guilds)\/([^/]+)\/?$/.exec(url.pathname);
  if (!parts) return "";
  let name: string;
  try {
    name = decodeURIComponent(parts[2]);
  } catch {
    return "";
  }
  const id = segment(parts[1], name);
  if (!id) return "";
  const image = new URL(`/api/cards/${id}.png`, url.origin).href;
  const embed = {
    component: {
      type: 17,
      components: [{ type: 12, items: [{ media: { url: image } }] }],
    },
  };
  return [
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${name} · Sequoia">`,
    `<meta property="og:image" content="${image}">`,
    '<meta property="og:image:type" content="image/png">',
    `<script id="discord:component-embed" type="application/json">${JSON.stringify(embed).replaceAll("<", "\\u003c")}</script>`,
  ].join("\n");
}

// The ordinary page loads Wynncraft, series and roster data. Discord has a
// single fetch budget for both the HTML and its media and needs only the head.
export function crawlerPage(request: Request, head: string): Response | undefined {
  if (!head || request.method !== "GET" || !/\bDiscordbot\/\d/i.test(request.headers.get("user-agent") ?? "")) {
    return undefined;
  }
  return new Response(`<!doctype html><html><head><meta charset="utf-8">${head}</head><body></body></html>`, {
    headers: { "content-type": "text/html; charset=utf-8", vary: "User-Agent", "cache-control": "private, no-store" },
  });
}

export async function cardImage(kind: string, name: string): Promise<Response> {
  const id = segment(kind, name);
  if (!id) return new Response(null, { status: 404 });
  const origin = SEQUOIA_DISCORD_MANAGEMENT_URL;
  if (!origin) return new Response(null, { status: 503 });
  try {
    // Use global fetch without cookies, bearer tokens or SvelteKit's inherited headers.
    const response = await fetch(`${origin.replace(/\/$/, "")}/v1/cards/${id}`, {
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(3_000),
    });
    if (response.status !== 200 || response.headers.get("content-type") !== "image/png" || !response.body) {
      await response.body?.cancel();
      return new Response(null, { status: response.status === 404 ? 404 : 502 });
    }
    return new Response(response.body, {
      headers: { "content-type": "image/png", "cache-control": "public, max-age=60, stale-while-revalidate=300" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
