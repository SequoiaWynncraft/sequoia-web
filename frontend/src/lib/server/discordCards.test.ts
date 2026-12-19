import { afterEach, describe, expect, it, vi } from "vitest";
import { cardHead, cardImage, crawlerPage } from "./discordCards.js";

const env = vi.hoisted(() => ({ SEQUOIA_DISCORD_MANAGEMENT_URL: "http://sierra:8082" }));
vi.mock("$app/env/private", () => env);
afterEach(() => {
  env.SEQUOIA_DISCORD_MANAGEMENT_URL = "http://sierra:8082";
  vi.unstubAllGlobals();
});

describe("Discord card previews", () => {
  it.each(["players/Notch", "guilds/Pine%20Forest", "players/00112233-4455-6677-8899-aabbccddeeff"])(
    "serves the same absolute card to the crawler and Open Graph on %s",
    async (path) => {
      const url = new URL(`https://seqwawa.com/statistics/global/${path}?tab=activity`);
      const head = cardHead(url);
      const image = `https://seqwawa.com/api/cards/${path}.png`;
      const req = new Request(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)" } });
      expect(crawlerPage(new Request(url), head)).toBeUndefined();
      const bot = crawlerPage(req, head);
      expect(bot?.headers.get("content-type")).toContain("text/html");
      const html = await bot?.text();
      expect(html).toContain(`<head><meta charset="utf-8">${head}</head>`);
      expect(html).toContain(`property="og:image" content="${image}"`);
      const payload = html?.match(/<script id="discord:component-embed" type="application\/json">(.*?)<\/script>/)?.[1];
      expect(JSON.parse(payload ?? "null")).toEqual({
        component: { type: 17, components: [{ type: 12, items: [{ media: { url: image } }] }] },
      });
    },
  );

  it("only requests public PNGs, with no inherited session or upstream headers", async () => {
    const bytes = new Uint8Array([0x89, 80, 78, 71, 0, 0xff]);
    const upstream = vi.fn().mockResolvedValue(new Response(bytes, {
      headers: { "content-type": "image/png", "set-cookie": "private", "x-request-id": "internal" },
    }));
    vi.stubGlobal("fetch", upstream);
    const image = await cardImage("guilds", "Pine Forest");
    expect(upstream).toHaveBeenCalledWith("http://sierra:8082/v1/cards/guilds/Pine%20Forest", {
      credentials: "omit", redirect: "error", signal: expect.any(AbortSignal),
    });
    expect(image.headers.get("set-cookie")).toBeNull();
    expect(image.headers.get("x-request-id")).toBeNull();
    expect(image.headers.get("cache-control")).toContain("public");
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(bytes);
  });

  it("omits unsupported routes and never relays listener errors or other media", async () => {
    const upstream = vi.fn().mockResolvedValue(new Response("internal", { headers: { "content-type": "text/html" } }));
    vi.stubGlobal("fetch", upstream);
    for (const [kind, name] of [["presence", "Sequoia"], ["guilds", "All"], ["players", "a/b"], ["players", ".."], ["guilds", "<script>"]]) {
      expect(cardHead(new URL(`https://seqwawa.com/statistics/global/${kind}/${encodeURIComponent(name)}`))).toBe("");
      expect((await cardImage(kind, name)).status).toBe(404);
    }
    expect(upstream).not.toHaveBeenCalled();
    const wrong = await cardImage("players", "Notch");
    expect(wrong.status).toBe(502);
    expect(await wrong.text()).toBe("");
    env.SEQUOIA_DISCORD_MANAGEMENT_URL = "";
    expect(cardHead(new URL("https://seqwawa.com/statistics/global/players/Notch"))).toBe("");
    expect((await cardImage("players", "Notch")).status).toBe(503);
  });
});
