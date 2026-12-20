import { createClient } from "@libsql/client";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { readableTheme } from "#lib/events/theme.js";
import type { GuildEvent } from "#lib/events/types.js";
import { eventStore } from "./eventStore";
import { GET as active } from "../../routes/api/events/active/+server";
import { GET as awards } from "../../routes/internal/v1/events/awards/+server";
import { actions } from "../../routes/manage/events/[slug]/+page.server";

vi.mock("$app/env/private", () => ({
  SEQUOIA_BACKEND_INTERNAL_TOKEN: "internal-test",
  SEQUOIA_BACKEND_URL: "https://backend.test",
  SEQUOIA_WEB_BACKEND_INTERNAL_TOKEN: "tracker-test",
  SEQUOIA_WEB_BACKEND_URL: "https://tracker.test",
}));
vi.mock("./db", () => ({ database: async () => db }));
vi.mock("./eventManagers", () => ({ requireEventManager: async () => ({}) }));
vi.mock("./auditLog", () => ({ recordAudit: async () => true }));
vi.mock("./guildStats", () => ({ getGuildStats: async () => ({ stale: false, members }) }));
vi.mock("./rankProfiles", () => ({
  getLinkedRankProfilesResult: async () => ({ stale: false, data: { source: {}, profiles: [] } }),
}));

const db = createClient({ url: ":memory:" });
const now = Date.parse("2026-07-20T12:00:00Z");
const date = (days: number) => new Date(now + days * 86_400_000).toISOString();
const members = Array.from({ length: 11 }, (_, i) => ({
  uuid: `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, "0")}`,
  username: `Member${i}`,
  rank: "recruit",
}));
const entries = members.map(({ uuid, username, rank }, i) => ({
  player_uuid: uuid.replaceAll("-", "").toUpperCase(), username, rank, raids: 25 - i,
}));
const live: GuildEvent = {
  slug: "summer",
  name: "Summer",
  tagline: "Guild raids",
  theme: { sky: ["#eeeeee", "#ffffff"], accent: "#111111", accentSecondary: "#222222", star: "#aaaaaa" },
  icon: { file: "raid_icon_nol_transparent.png", placements: ["hero"] },
  access: "public",
  startsAt: date(-20),
  endsAt: date(10),
  tracker: { eventId: "summer", tracking: "api" },
  goals: [{
    metricLabel: "Clears", feed: "raidRuns", countRaid: "Orphion's Nexus of Light",
    milestones: [{ at: 100, unlock: "Draw" }, { at: 500, unlock: "Bonus", label: "Final" }],
  }],
  personalMilestones: [
    { id: "entry", at: 1, unlock: "Entry" },
    { id: "bronze", at: 25, unlock: "Bronze", leaf: 500 },
    { id: "silver", at: 50, unlock: "Silver", leaf: 1000 },
  ],
};

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  await eventStore.insert(live, { published: true });
  await eventStore.insert({ ...live, slug: "draft" }, { published: false });
  await eventStore.insert({
    ...live, slug: "recent", endsAt: date(-14), tracker: { eventId: "recent", tracking: "api" },
  }, { published: true });
  await eventStore.insert({ ...live, slug: "old", endsAt: date(-15) }, { published: true });
  await eventStore.insert({ ...live, slug: "later", startsAt: date(8) }, { published: true });
  await eventStore.insert({
    ...live, slug: "soon", access: "members", startsAt: date(7), goals: undefined,
  }, { published: true });
});

afterAll(() => {
  vi.useRealTimers();
  db.close();
});

const trackers = ["summer", "recent"].map((id) => ({
  id, slug: id, name: id, starts_at: live.startsAt, ends_at: live.endsAt, tracking: "api",
}));

const upstream = vi.fn<typeof fetch>(async (url, init) => {
  const path = new URL(String(url)).pathname;
  if (path === "/auth/web/me") {
    const auth = new Headers(init?.headers).get("authorization");
    const uuid = auth === "Bearer mod" ? members[0].uuid : auth === "Bearer site" ? members[10].uuid : "outside";
    return Response.json({ discord_id: "1", minecraft_uuid: uuid });
  }
  if (path === "/internal/mod-raids/daily") {
    return Response.json({ days: [{ day: "2026-07-19", runs: 32 }, { day: "2026-07-20", runs: 10 }] });
  }
  if (path === "/v1/raid-events") return Response.json(trackers);
  if (path === "/v1/raid-events/summer/leaderboard" || path === "/v1/raid-events/recent/leaderboard") {
    return Response.json([...entries, { ...entries[0], player_uuid: "bbbbbbbb-0000-4000-8000-000000000001" }]);
  }
  throw new Error("Unexpected upstream request");
});

function input(authorization?: string, session?: string, override?: (path: string) => Response | undefined) {
  return {
    request: new Request("https://seqwawa.test/", { headers: authorization ? { authorization } : {} }),
    cookies: { get: (name: string) => name === "seq_session" ? session : undefined },
    fetch: (url: string, init?: RequestInit) => override?.(new URL(url).pathname) ?? upstream(url, init),
  } as never;
}

it("shares the live tracker for thirty seconds but resolves the viewer on each request", async () => {
  upstream.mockClear();
  const response = await active(input("Bearer mod", "site"));
  expect(response.headers.get("cache-control")).toContain("no-store");
  const { events } = await response.json();
  expect(events).toHaveLength(2);
  expect(events.find((row: GuildEvent) => row.slug === "soon")).toMatchObject({
    status: "upcoming", goal: null, raid: null, top: [],
  });
  expect(events.find((row: GuildEvent) => row.slug === "summer")).toEqual({
    slug: live.slug, name: live.name, tagline: live.tagline, url: "https://seqwawa.com/events/summer",
    status: "live", startsAt: live.startsAt, endsAt: live.endsAt, theme: readableTheme(live.theme),
    iconUrl: "https://api.seqwawa.com/assets/raid-icons/raid_icon_nol_transparent.png",
    unit: "raids", raid: "Orphion's Nexus of Light",
    goal: {
      label: "Clears", current: 42, target: 500,
      milestones: [{ at: 100, unlock: "Draw", label: null }, { at: 500, unlock: "Bonus", label: "Final" }],
    },
    you: {
      count: 25, rank: 1,
      milestones: [
        { id: "entry", at: 1, unlock: "Entry", leaf: null, reached: true },
        { id: "bronze", at: 25, unlock: "Bronze", leaf: 500, reached: true },
        { id: "silver", at: 50, unlock: "Silver", leaf: 1000, reached: false },
      ],
    },
    top: entries.slice(0, 10).map((row, i) => ({ username: row.username, uuid: members[i].uuid, count: row.raids })),
  });
  const site = await (await active(input(undefined, "site"))).json();
  expect(site.events.find((row: GuildEvent) => row.slug === "summer").you).toMatchObject({ count: 15, rank: 11 });
  const reads = () => upstream.mock.calls.filter(([url]) => String(url).endsWith("/leaderboard")).length;
  expect(reads()).toBe(1);
  expect(await (await active(input())).json()).toMatchObject({ events: [{ slug: "summer", you: null, top: [] }] });
  expect(await (await active(input("Bearer outsider"))).json()).toMatchObject({
    events: [{ slug: "summer", top: [], you: null }],
  });
  vi.setSystemTime(now + 30_000);
  await active(input("Bearer mod"));
  expect(reads()).toBe(2);
  vi.setSystemTime(now);
});

it.each([undefined, "internal-test", "Bearer tracker-test", "Bearer internal-tesx"])(
  "rejects missing or incorrect service credentials before loading awards",
  async (header) => {
    upstream.mockClear();
    expect((await awards(input(header, "site"))).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  },
);

it("awards only reached Leaf tiers to current members through day fourteen with stable ids", async () => {
  const read = async () => (await awards(input("Bearer internal-test"))).json();
  const result = await read();
  const playerUuid = members[0].uuid;
  expect(result.awards).toHaveLength(2);
  expect(result.awards).toEqual(expect.arrayContaining(["summer", "recent"].map((event) => ({
    awardId: `event:${event}:bronze:${playerUuid}`, playerUuid, leaf: 500, event,
    eventName: "Summer", milestone: "Bronze", at: 25,
  }))));
  const dashed = input("Bearer internal-test", undefined, (path) =>
    path.endsWith("/leaderboard") ? Response.json([{ ...entries[0], player_uuid: playerUuid }]) : undefined,
  );
  expect(await (await awards(dashed)).json()).toEqual(result);
});

it("refuses replacing or clearing a Leaf reward after start but allows changing the amount", async () => {
  const save = (id: string, leaf?: number) => {
    const personalMilestones = [
      { id, at: 30, unlock: "Updated", leaf },
      { id: "silver", at: 50, unlock: "Silver", leaf: 1000 },
    ];
    const event = { ...live, slug: "draft", personalMilestones };
    const body = new URLSearchParams({ payload: JSON.stringify({ event }), baseUpdatedAt: String(now) });
    const request = new Request("https://seqwawa.test/manage/events/draft", { method: "POST", body });
    return actions.save({ request, params: { slug: "draft" } } as never);
  };
  expect(await save("replacement", 750)).toMatchObject({ status: 400 });
  expect(await save("bronze")).toMatchObject({ status: 400 });
  expect(await save("bronze", 750)).toMatchObject({ saved: true });
});

it("returns no personal progress on a failed board and retries on the next request", async () => {
  vi.setSystemTime(now + 60_000);
  try {
    const failed = input("Bearer mod", undefined, (path) =>
      path.endsWith("/leaderboard") ? new Response(null, { status: 503 }) : undefined,
    );
    const first = await (await active(failed)).json();
    expect(first.events.find((row: GuildEvent) => row.slug === "summer").you).toBeNull();
    const retry = await (await active(input("Bearer mod"))).json();
    expect(retry.events.find((row: GuildEvent) => row.slug === "summer").you).toMatchObject({ count: 25 });
  } finally {
    vi.setSystemTime(now);
  }
});

it("uses dashed lowercase UUIDs in the top ten even for compact tracker IDs", async () => {
  const { events } = await (await active(input("Bearer mod"))).json();
  const top = events.find((row: GuildEvent) => row.slug === "summer").top;
  expect(top[0].uuid).toBe(members[0].uuid);
});

it("still lists awards for the healthy tracker when another board fails", async () => {
  const request = input("Bearer internal-test", undefined, (path) =>
    path === "/v1/raid-events/recent/leaderboard" ? new Response(null, { status: 503 }) : undefined,
  );
  expect(await (await awards(request)).json()).toMatchObject({ awards: [{ event: "summer" }] });
});

it("does not pay from the saved tracking type when metadata is unavailable", async () => {
  const request = input("Bearer internal-test", undefined, (path) =>
    path === "/v1/raid-events" ? new Response(null, { status: 503 }) : undefined,
  );
  expect(await (await awards(request)).json()).toEqual({ awards: [] });
});

it("pays for priced war points even when another war has no price", async () => {
  const request = input("Bearer internal-test", undefined, (path) => {
    if (path === "/v1/raid-events") return Response.json([{ ...trackers[0], tracking: "wars" }]);
    if (path === "/internal/war-points/leaderboard") {
      return Response.json({
        entries: [{ ...entries[0], war_points: 25, war_count: 3, unavailable_war_count: 1 }],
      });
    }
  });
  expect(await (await awards(request)).json()).toMatchObject({
    awards: [{ event: "summer", playerUuid: members[0].uuid }],
  });
});

it.each(["api", "mod", "wars"])("isolates invalid %s boards and retries without caching zero", async (tracking) => {
  const event = { ...live, slug: `invalid-${tracking}` };
  const list = vi.spyOn(eventStore, "list").mockResolvedValue([{ event, published: true, updatedAt: now }]);
  const feed = (reply: () => Response) => (path: string) => {
    if (path === "/v1/raid-events") return Response.json([{ ...trackers[0], tracking }, trackers[1]]);
    if (path.endsWith("/leaderboard") && !path.includes("/recent/")) return reply();
  };
  try {
    const consumed = new Response("[]");
    await consumed.text();
    for (const broken of [
      feed(() => consumed),
      feed(() => new Response("{")),
      feed(() => Response.json({})),
      feed(() => Response.json({ entries: {} })),
    ]) {
      const result = await (await active(input("Bearer mod", undefined, broken))).json();
      expect(result.events[0].you).toBeNull();
      const paid = await (await awards(input("Bearer internal-test", undefined, broken))).json();
      expect(paid).toMatchObject({ awards: [{ event: "recent" }] });
    }
    const healthy = feed(() => Response.json(tracking === "api" ? entries : {
      entries: [{ ...entries[0], war_points: 25, war_count: 3, unavailable_war_count: 0 }],
    }));
    const retry = await (await active(input("Bearer mod", undefined, healthy))).json();
    expect(retry.events[0].you).toMatchObject({ count: 25 });
  } finally {
    list.mockRestore();
  }
});
