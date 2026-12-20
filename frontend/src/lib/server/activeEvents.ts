import { eventStatus } from "#lib/events/helpers.js";
import { raidIconUrl } from "#lib/events/raidIcons.js";
import { readableTheme } from "#lib/events/theme.js";
import { standingsUnit, type GuildEvent } from "#lib/events/types.js";
import type { Viewer } from "#lib/site/viewer.js";

import { loadEventProgress, loadTrackerStandings, viewerStanding } from "./eventProgress";
import { eventStore, type StoredEvent } from "./eventStore";
import { canSeeEvent, resolveEventAudience } from "./eventVisibility";
import { canonicalUuid } from "./playerCard";

const WEEK = 7 * 86_400_000;

async function sharedEvent(fetchImpl: typeof fetch, event: GuildEvent, now: Date) {
  const { progress } = await loadEventProgress(fetchImpl, event, now, "firstGoal");
  const goal = event.goals?.[0];
  return {
    slug: event.slug,
    name: event.name,
    tagline: event.tagline,
    url: `https://seqwawa.com/events/${event.slug}`,
    status: eventStatus(event, now),
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    theme: readableTheme(event.theme),
    iconUrl: event.icon ? raidIconUrl(event.icon.file) : null,
    raid: goal?.countRaid ?? null,
    goal: goal
      ? {
          label: goal.metricLabel,
          current: progress[0] ?? goal.finalTotal ?? null,
          target: goal.milestones.at(-1)!.at,
          milestones: goal.milestones.map(({ at, unlock, label }) => ({ at, unlock, label: label ?? null })),
        }
      : null,
  };
}

interface CachedEvent {
  updatedAt: number;
  expires: number;
  shared: ReturnType<typeof sharedEvent>;
  board?: ReturnType<typeof loadTrackerStandings>;
}

const cache = new Map<string, CachedEvent>();

function cachedEvent(fetchImpl: typeof fetch, { event, updatedAt }: StoredEvent, now: Date) {
  const cached = cache.get(event.slug);
  if (cached && cached.updatedAt === updatedAt && cached.expires > now.getTime()) return cached;
  const start = Date.parse(event.startsAt ?? "");
  const entry: CachedEvent = {
    updatedAt,
    expires: Math.min(now.getTime() + 30_000, start > now.getTime() ? start : Infinity),
    shared: sharedEvent(fetchImpl, event, now),
  };
  cache.set(event.slug, entry);
  return entry;
}

export async function activeEvents(fetchImpl: typeof fetch, viewer: Viewer | null, now: Date) {
  const [stored, { audience, roster }] = await Promise.all([
    eventStore.list(),
    resolveEventAudience(fetchImpl, viewer),
  ]);
  const member = audience === "member" || audience === "manager";
  for (const [slug, entry] of cache) {
    if (entry.expires <= now.getTime()) cache.delete(slug);
  }
  const visible = stored.filter(({ event, published }) => {
    if (!published || !event.startsAt || !event.endsAt) return false;
    if (Date.parse(event.startsAt) > now.getTime() + WEEK) return false;
    if (eventStatus(event, now) === "ended") return false;
    return event.access === "public" || canSeeEvent(event, published, audience, now);
  });

  const events = await Promise.all(
    visible.map(async (row) => {
      const { event } = row;
      const cached = cachedEvent(fetchImpl, row, now);
      if (member && event.tracker && eventStatus(event, now) === "live") {
        cached.board ??= loadTrackerStandings(fetchImpl, event.tracker, roster).then((board) => {
          if (board.error !== null) delete cached.board;
          return board;
        });
      }
      const [shared, board] = await Promise.all([cached.shared, member ? cached.board : undefined]);
      const mine = viewer && board ? viewerStanding(board, viewer.minecraftUuid) : null;
      const count = mine?.count ?? 0;
      return {
        ...shared,
        unit: board?.unit ?? standingsUnit(event.tracker?.tracking),
        you: viewer && board && board.error == null
          ? {
              count,
              rank: mine?.rank ?? null,
              milestones: (event.personalMilestones ?? []).map(({ id, at, unlock, leaf }) => ({
                id, at, unlock, leaf: leaf ?? null, reached: count >= at,
              })),
            }
          : null,
        top: (board?.leaderboard ?? []).slice(0, 10).map(({ username, player_uuid, raids }) => ({
          username, uuid: canonicalUuid(player_uuid) ?? player_uuid, count: raids,
        })),
      };
    }),
  );
  return { events };
}
