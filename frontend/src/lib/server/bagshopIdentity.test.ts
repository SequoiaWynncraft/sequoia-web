import { jwtVerify } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";

import { proxyToBagshop } from "./bagshop";

const env = vi.hoisted(() => ({ BAGSHOP_API_URL: "http://shop", BAGSHOP_JWT_SECRET: "x".repeat(64) }));
vi.mock("$app/env/private", () => env);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("shop identity", () => {
  it("keeps inventory public and signed-out orders unauthorized", async () => {
    const shop = vi.fn(async (url: string, init: RequestInit) => {
      expect(new Headers(init.headers).has("authorization")).toBe(false);
      return url === "http://shop/inventory" ? Response.json([]) : Response.json({}, { status: 401 });
    });
    vi.stubGlobal("fetch", shop);
    const inventory = await proxyToBagshop({ method: "GET", path: "inventory", token: undefined });
    expect(await inventory.json()).toEqual([]);
    const orders = await proxyToBagshop({ method: "GET", path: "orders/mine", token: undefined });
    expect(orders.status).toBe(401);
  });

  it("signs only the verified member and expires the shop token after one minute", async () => {
    const user = {
      minecraft_uuid: "123e4567-e89b-12d3-a456-426614174000",
      minecraft_username: "Fixture",
      discord_id: "123",
      discord_username: "example",
    };
    const session = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ...user, website_admin: true }));
    const shop = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", shop);
    const before = Math.floor(Date.now() / 1000);
    const response = await proxyToBagshop({
      method: "POST", path: "orders/42/cancel", token: "member-session",
      body: JSON.stringify({ minecraft_uuid: "someone-else", discord_id: "999" }),
    }, session);
    expect(response.status).toBe(204);
    expect(session).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/web\/me$/), expect.objectContaining({
      headers: { authorization: "Bearer member-session" },
    }));
    expect(shop).toHaveBeenCalledTimes(1);
    const [, init] = shop.mock.calls[0];
    const bearer = new Headers(init?.headers).get("authorization")!;
    expect(bearer).toMatch(/^Bearer /);
    const token = bearer.slice(7);
    const key = new TextEncoder().encode(env.BAGSHOP_JWT_SECRET);
    const { payload } = await jwtVerify(token, key);
    expect(payload).toEqual({ ...user, exp: expect.any(Number) });
    expect(payload.exp).toBeGreaterThanOrEqual(before + 60);
    expect(payload.exp).toBeLessThanOrEqual(Math.floor(Date.now() / 1000) + 60);
    await expect(jwtVerify(token, key, { currentDate: new Date(payload.exp! * 1000) }))
      .rejects.toMatchObject({ code: "ERR_JWT_EXPIRED" });
  });

  it.each(["503", "timeout"])("keeps a session lookup %s distinct from an expired session", async (failure) => {
    const session = vi.fn<typeof fetch>();
    if (failure === "503") session.mockResolvedValue(new Response(null, { status: 503 }));
    else session.mockRejectedValue(new DOMException("Timed out", "TimeoutError"));
    const shop = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", shop);
    const response = await proxyToBagshop({ method: "GET", path: "orders/mine", token: "member" }, session);
    expect(response.status).toBe(503);
    expect(shop).not.toHaveBeenCalled();
  });

  it("refuses an expired browser session without sending it to the shop", async () => {
    const session = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 401 }));
    const shop = vi.fn<typeof fetch>().mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", shop);
    const response = await proxyToBagshop({ method: "GET", path: "orders/mine", token: "expired" }, session);
    expect(response.status).toBe(401);
    expect(shop).not.toHaveBeenCalled();
  });
});
