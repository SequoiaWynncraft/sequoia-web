import type { PageServerLoad } from "./$types";

import { eventStatus } from "#lib/events/helpers.js";
import type { StandingsUnit } from "#lib/events/types.js";
import { eventTeaser, viewerEvent, type ViewerEvent } from "#lib/events/viewerEvent.js";
import { canSeeEvent, resolveEventAudience, type Membership } from "#lib/server/eventVisibility.js";
import { eventStore } from "#lib/server/eventStore.js";
import { loadEventProgress, loadTrackerStandings, viewerStanding } from "#lib/server/eventProgress.js";
import { raffleRollStore } from "#lib/server/raffleRolls.js";
import {
  getLinkedRankProfiles,
  memberRanksByUuid,
  type MemberRankEntry,
} from "#lib/server/rankProfiles.js";
import { requestError } from "#lib/server/requestError.js";
import { viewerLeaderboardError, type RaidLeaderboardEntry } from "#lib/server/raidEventBoards.js";
import { getGuildStats } from "#lib/server/guildStats.js";
import type { GuildMemberStats } from "#lib/api/guildStats.js";

export const prerender = false;

const RANKS_GRACE_MS = 1500;

const EMPTY_RANKS: Record<string, MemberRankEntry> = {};

export type Standings =
  | { state: "signin" }
  | { state: "unverified" }
  | { state: "notMember" }
  | {
      state: "board";
      leaderboard: RaidLeaderboardEntry[];
      error: string | null;
      unit: StandingsUnit;
    };

export const load: PageServerLoad = async ({ fetch, locals, params, parent }) => {
  const stored = await eventStore.get(params.slug);
  if (!stored) requestError(locals, 404, "No such event");
  const event = stored.event;
  const now = new Date();

  const { viewer } = await parent();
  const [{ audience, roster: freshRoster }, staleStats] = await Promise.all([
    resolveEventAudience(fetch, viewer),
    viewer?.websiteAdmin
      ? getGuildStats(fetch, { allowStale: true }).catch(() => null)
      : Promise.resolve(null),
  ]);
  if (!canSeeEvent(event, stored.published, audience, now)) {
    requestError(locals, 404, "No such event");
  }

  const status = eventStatus(event, now);
  const today = now.toISOString().slice(0, 10);

  const roster: GuildMemberStats[] | null = freshRoster ?? staleStats?.members ?? null;
  const membership: Membership = !viewer
    ? "signin"
    : audience === "manager"
      ? "member"
      : freshRoster === null
        ? "unverified"
        : audience === "member"
          ? "member"
          : "notMember";

  if (event.access === "members" && membership !== "member") {
    // Typed as the full view so both branches give the page one `data.event` type.
    const teaser: ViewerEvent = eventTeaser(event);
    return {
      event: teaser,
      status,
      draft: false,
      manager: false,
      locked: true as const,
      lockReason: membership,
      chart: null,
      days: null,
      progress: null,
      today,
      standings: null,
      viewerRaids: null,
      spinningSlots: [] as string[],
    };
  }

  const { chart, days, progress } = await loadEventProgress(fetch, event, now, "page");

  let standings: Standings | null = null;
  let viewerRaids: number | null = null;
  let viewerPendingWars = 0;
  if (event.tracker && event.startsAt && event.endsAt && status !== "upcoming") {
    if (membership === "member") {
      const ranksPromise = getLinkedRankProfiles(fetch)
        .then(memberRanksByUuid)
        .catch(() => EMPTY_RANKS);
      const { unit, ...result } = await loadTrackerStandings(fetch, event.tracker, roster);
      if (result.leaderboard.length > 0) {
        const ranks = await Promise.race([
          ranksPromise,
          new Promise<Record<string, MemberRankEntry>>((resolve) => {
            setTimeout(resolve, RANKS_GRACE_MS, EMPTY_RANKS);
          }),
        ]);
        result.leaderboard = result.leaderboard.map((entry) => {
          const standing = ranks[entry.player_uuid.toLowerCase()];
          return {
            ...entry,
            insigniaUrl: standing?.insigniaUrl ?? null,
            insignia: standing?.insignia ?? null,
            progressionRank: standing?.rank ?? null,
            progressionRankColor: standing?.rankColor ?? null,
          };
        });
      }
      standings = {
        state: "board",
        leaderboard: result.leaderboard,
        error: viewerLeaderboardError(result.error),
        unit,
      };
      if (viewer) {
        const mine = viewerStanding(result, viewer.minecraftUuid);
        viewerRaids = mine.count;
        viewerPendingWars = mine.pendingWars;
      }
    } else {
      standings = { state: membership };
    }
  }

  const spinningSlots =
    event.raffles?.length && (event.raffleHideWheel !== true || audience === "manager")
      ? (await raffleRollStore.latestForEvent(params.slug).catch(() => []))
          .filter((roll) => roll.pending || roll.state === "spinning")
          .map((roll) => `${roll.raffleId}:${roll.slot}`)
      : [];

  return {
    event: viewerEvent(event, { spinningSlots }),
    status,
    draft: !stored.published,
    manager: audience === "manager",
    locked: false as const,
    lockReason: null,
    chart: chart && { label: chart.label },
    days,
    progress,
    today,
    standings,
    viewerRaids,
    viewerPendingWars,
    spinningSlots,
  };
};
