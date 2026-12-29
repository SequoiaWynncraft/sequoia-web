import { createClient } from "@libsql/client";
import { afterAll, expect, it, vi } from "vitest";

const viewer = vi.hoisted(() => ({ discordId: "1", minecraftUuid: "", discordUsername: "manager" }));
vi.mock("./eventManagers", () => ({ requireEventManager: vi.fn(async () => viewer) }));
vi.mock("./auditLog", () => ({ recordAudit: vi.fn(async () => true) }));
const db = createClient({ url: ":memory:" });
vi.mock("./db", () => ({ database: async () => db }));
afterAll(() => db.close());

import { createTrackerAction } from "./trackerAdmin";

function submit(payload: Record<string, unknown>, fetchImpl: typeof fetch) {
  const body = new FormData();
  body.set("trackerPayload", JSON.stringify(payload));
  return createTrackerAction({
    request: new Request("https://seqwawa.test/manage/events/new?/createTracker", { method: "POST", body }),
    cookies: { get: () => "session" } as never,
    fetch: fetchImpl,
    locals: { requestId: "request-1" },
  });
}

it("rejects an impossible date before saving", async () => {
  const result = await submit(
    { name: "Summer", startsAt: "2026-02-30T18:00:00Z", endsAt: "2026-03-12T18:00:00Z", tracking: "api" },
    fetch,
  );
  expect(result).toMatchObject({ status: 400, data: { trackerError: "the tracker needs a start and an end" } });
});

it("creates and edits a tracker without a separate service, keeping its id and slug", async () => {
  const { updateTrackerAction } = await import("./trackerAdmin");
  const { loadRaidEvents } = await import("./raidEventBoards");
  const offline = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
  const payload = { name: "Summer", startsAt: "2026-07-05T20:00:00+02:00", endsAt: "2026-07-12T18:00:00Z", tracking: "mod" };
  const created = await submit(payload, offline);
  expect(created).toMatchObject({ trackerCreated: { startsAt: "2026-07-05T18:00:00.000Z" } });
  const [event] = await loadRaidEvents();
  const edit = (tracking: string) => updateTrackerAction({
    request: new Request("https://seqwawa.test/", {
      method: "POST",
      body: new URLSearchParams({ trackerPayload: JSON.stringify({ ...payload, id: event.id, name: "Fall", tracking }) }),
    }),
    cookies: {} as never, fetch: offline, locals: { requestId: "edit" },
  });
  expect(await edit("wars")).toMatchObject({ status: 400 });
  expect(await edit("api")).toMatchObject({ trackerUpdated: { id: event.id, name: "Fall" } });
  expect(await loadRaidEvents()).toEqual([{ ...event, name: "Fall", tracking: "api" }]);
  expect(offline).not.toHaveBeenCalled();
});

it("keeps a finished result in its original order without asking for credits", async () => {
  const { loadRaidEvents, loadTrackerLeaderboard } = await import("./raidEventBoards");
  await loadRaidEvents();
  await db.executeMultiple(`
    INSERT INTO raid_events VALUES ('done', 'past', 'Past', '2026-07-04T00:00:00Z', '2026-07-18T00:00:00Z', 'api', NULL, '2026-07-04T00:00:00Z', 1);
    INSERT INTO raid_results VALUES ('done', 2, 'b', 'Beta', 'chief', 3), ('done', 1, 'a', 'Alpha', 'captain', 3);
  `);
  const finished = (await loadRaidEvents()).find((event) => event.id === "done")!;
  const offline = vi.fn<typeof fetch>();
  expect(await loadTrackerLeaderboard(offline, finished)).toEqual({
    error: null,
    leaderboard: [
      { player_uuid: "a", username: "Alpha", rank: "captain", raids: 3 },
      { player_uuid: "b", username: "Beta", rank: "chief", raids: 3 },
    ],
  });
  expect(offline).not.toHaveBeenCalled();
});
