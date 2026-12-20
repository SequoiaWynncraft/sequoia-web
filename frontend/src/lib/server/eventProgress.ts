import type { GuildMemberStats } from "#lib/api/guildStats.js";
import { eventChart, eventStatus } from "#lib/events/helpers.js";
import { standingsUnit, type GuildEvent, type StandingsUnit } from "#lib/events/types.js";
import { loadEventRaidCounts, sumCounts, type EventDayCount } from "#lib/server/eventActivity.js";
import { loadGoalProgress } from "#lib/server/goalProgress.js";
import { loadModRunCounts } from "#lib/server/modActivity.js";
import {
  LEADERBOARD_UNAVAILABLE,
  loadModLeaderboard,
  loadRaidEvents,
  loadTrackerLeaderboard,
  sameUuid,
  type LeaderboardResult,
} from "#lib/server/raidEventBoards.js";

export async function loadEventProgress(
  fetch: typeof globalThis.fetch,
  event: GuildEvent,
  now: Date,
  scope: "page" | "firstGoal",
) {
  const status = eventStatus(event, now);
  const goals = scope === "page" ? event.goals ?? [] : event.goals?.slice(0, 1) ?? [];
  const chart = scope === "page" ? eventChart(event) : null;
  let days: EventDayCount[] | null = null;
  let progress: (number | null)[] = goals.map(() => null);
  if ((status === "live" || status === "ended") && event.startsAt) {
    const windowTo = status === "ended" && event.endsAt ? event.endsAt : now.toISOString();
    const window = { from: event.startsAt, to: windowTo };
    const daysPromise = chart
      ? chart.source === "raidRuns"
        ? loadModRunCounts(fetch, { from: window.from, to: window.to, raid: chart.countRaid })
        : loadEventRaidCounts(fetch, { ...window, countRaid: chart.countRaid }).catch(() => null)
      : Promise.resolve(null);
    const progressPromises = goals.map((goal) => {
      if (!goal.feed) return Promise.resolve(null);
      const sameAsChart =
        chart !== null &&
        goal.feed === chart.source &&
        (chart.countRaid ?? null) === (goal.countRaid ?? null);
      if (sameAsChart) return daysPromise.then((shared) => (shared === null ? null : sumCounts(shared)));
      return loadGoalProgress(fetch, goal, window);
    });
    [days, ...progress] = await Promise.all([daysPromise, ...progressPromises]);
  }
  return { chart, days, progress };
}

export function viewerStanding(result: LeaderboardResult, uuid: string) {
  const index = result.leaderboard.findIndex((entry) => sameUuid(entry.player_uuid, uuid));
  const mine = result.leaderboard[index];
  return {
    count: result.error ? null : (mine?.raids ?? 0),
    pendingWars: result.error ? 0 : (mine?.pendingWars ?? 0),
    rank: index === -1 ? null : index + 1,
  };
}

export async function loadTrackerStandings(
  fetchImpl: typeof fetch,
  tracker: NonNullable<GuildEvent["tracker"]>,
  roster: GuildMemberStats[] | null,
): Promise<LeaderboardResult & { unit: StandingsUnit }> {
  const tracked = (await loadRaidEvents(fetchImpl)).find((entry) => entry.id === tracker.eventId);
  const tracking = tracked?.tracking ?? tracker.tracking;
  const unit = standingsUnit(tracking);
  if (tracking === "api") return { ...(await loadTrackerLeaderboard(fetchImpl, tracker.eventId)), unit };
  if (!tracked || roster === null) {
    return { leaderboard: [], error: LEADERBOARD_UNAVAILABLE, unit };
  }
  const board = await loadModLeaderboard(
    fetchImpl,
    { starts_at: tracked.starts_at, ends_at: tracked.ends_at, raid: tracked.raid },
    roster,
    tracking,
  );
  return { ...board, unit };
}
