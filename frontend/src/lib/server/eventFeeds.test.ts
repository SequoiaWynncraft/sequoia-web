import { createClient } from "@libsql/client";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { readableTheme } from "#lib/events/theme.js";
import type { GuildEvent } from "#lib/events/types.js";
import { eventStore } from "./eventStore";
import { GET as active } from "../../routes/api/events/active/+server";
import { GET as awards } from "../../routes/internal/v1/events/awards/+server";

vi.mock("$app/env/private", () => ({
  SEQUOIA_BACKEND_INTERNAL_TOKEN: "internal-test",
  SEQUOIA_BACKEND_URL: "https://backend.test",
  SEQUOIA_WEB_BACKEND_INTERNAL_TOKEN: "tracker-test",
  SEQUOIA_WEB_BACKEND_URL: "https://tracker.test",
}));
vi.mock("./db", () => ({ database: async () => db }));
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
  await eventStore.insert({ ...live, slug: "recent", endsAt: date(-14) }, { published: true });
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
  if (path === "/v1/raid-events") return Response.json([]);
  if (path === "/v1/raid-events/summer/leaderboard") {
    return Response.json([...entries, { ...entries[0], player_uuid: "bbbbbbbb-0000-4000-8000-000000000001" }]);
  }
  throw new Error("Unexpected upstream request");
});

function input(authorization?: string, session?: string) {
  return {
    request: new Request("https://seqwawa.test/", { headers: authorization ? { authorization } : {} }),
    cookies: { get: (name: string) => name === "seq_session" ? session : undefined },
    fetch: upstream,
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
    top: entries.slice(0, 10).map((row) => ({ username: row.username, uuid: row.player_uuid, count: row.raids })),
  });
  const site = await (await active(input(undefined, "site"))).json();
  expect(site.events.find((row: GuildEvent) => row.slug === "summer").you).toMatchObject({ count: 15, rank: 11 });
  const reads = () => upstream.mock.calls.filter(([url]) => String(url).endsWith("/leaderboard")).length;
  expect(reads()).toBe(1);
  expect(await (await active(input())).json()).toMatchObject({ events: [{ slug: "summer", you: null, top: [] }] });
  expect(await (await active(input("Bearer outsider"))).json()).toMatchObject({
    events: [{ slug: "summer", top: [], you: { count: 0, rank: null } }],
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
  entries[0].player_uuid = playerUuid;
  expect(await read()).toEqual(result);
});
