import { eventStatus } from "#lib/events/helpers.js";

import { eventStore } from "./eventStore";
import { getGuildStats } from "./guildStats";
import { canonicalUuid } from "./playerCard";
import { loadTrackerBoard, resolveTrackedEvent } from "./raidEventBoards";

const AWARD_WINDOW = 14 * 86_400_000;

export async function eventAwards(fetchImpl: typeof fetch, now: Date) {
  const events = (await eventStore.listPublished()).flatMap((event) => {
    const { tracker, personalMilestones, endsAt } = event;
    if (!tracker || !endsAt || !personalMilestones?.some((tier) => tier.leaf)) return [];
    const status = eventStatus(event, now);
    const recent = status === "ended" && Date.parse(endsAt) >= now.getTime() - AWARD_WINDOW;
    return status === "live" || recent ? [{ event, tracker, personalMilestones }] : [];
  });
  if (!events.length) return { awards: [] };
  const stats = await getGuildStats(fetchImpl).catch(() => null);
  if (!stats || stats.stale) return null;

  const batches = await Promise.all(
    events.map(async ({ event, tracker, personalMilestones }) => {
      const tracked = await resolveTrackedEvent(fetchImpl, tracker.eventId);
      if (!tracked?.tracking) return [];
      const board = await loadTrackerBoard(fetchImpl, tracker, stats.members, {}, tracked);
      if (board.error !== null) return [];

      const seen = new Set<string>();
      return board.leaderboard.flatMap(({ player_uuid, raids, pendingWars = 0 }) => {
        if (pendingWars > 0) return [];
        const playerUuid = canonicalUuid(player_uuid);
        if (!playerUuid || !Number.isFinite(raids)) return [];
        return personalMilestones.flatMap(({ id, at, unlock, leaf }) => {
          if (!leaf || raids < at) return [];
          const awardId = `event:${event.slug}:${id}:${playerUuid}`;
          if (seen.has(awardId)) return [];
          seen.add(awardId);
          return [{ awardId, playerUuid, leaf, event: event.slug, eventName: event.name, milestone: unlock, at }];
        });
      });
    }),
  );
  return { awards: batches.flat() };
}
