import { isRecord } from "#lib/api/guards.js";

const DAY_MS = 86_400_000;

export interface GuildLevelUp {
  level: number;
  fromLevel: number;
  observedAt: string;
}

export interface GuildLevelStatus {
  level: number;
  xpPercent: number;
  observedAt: string;
}

export interface GuildLevelTracker {
  current: GuildLevelStatus;
  history: GuildLevelUp[];
  payoutText: string | null;
}

export function dayGap(fromIso: string, toIso: string): string {
  return ((Date.parse(toIso) - Date.parse(fromIso)) / DAY_MS).toFixed(4);
}

export interface GuildLevelHistoryEntry {
  level: number;
  observed_at: string;
  baseline?: boolean;
}

export interface GuildLevelHistoryResponse {
  guild_uuid: string;
  name: string;
  prefix: string;
  current_level: number;
  level_observed_at: string;
  entries: GuildLevelHistoryEntry[];
}

export function isGuildLevelHistoryResponse(
  value: unknown,
): value is GuildLevelHistoryResponse {
  return (
    isRecord(value) &&
    typeof value.guild_uuid === "string" &&
    typeof value.name === "string" &&
    typeof value.prefix === "string" &&
    typeof value.current_level === "number" &&
    typeof value.level_observed_at === "string" &&
    Array.isArray(value.entries) &&
    value.entries.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry.level === "number" &&
        typeof entry.observed_at === "string" &&
        (entry.baseline === undefined || typeof entry.baseline === "boolean"),
    )
  );
}

export function toLevelUps(entries: readonly GuildLevelHistoryEntry[]): GuildLevelUp[] {
  const usable = entries
    .filter(
      (entry) =>
        Number.isInteger(entry.level) &&
        entry.level > 0 &&
        Number.isFinite(Date.parse(entry.observed_at)),
    )
    .sort((a, b) => Date.parse(a.observed_at) - Date.parse(b.observed_at));

  if (usable.length === 0) return [];

  const explicitBaselineIndex = usable.findIndex((entry) => entry.baseline === true);
  const baselineIndex = explicitBaselineIndex >= 0 ? explicitBaselineIndex : 0;
  let previousLevel = usable[baselineIndex]!.level;
  const oldestFirst: GuildLevelUp[] = [];
  for (const entry of usable.slice(baselineIndex + 1)) {
    if (entry.level <= previousLevel) continue;
    oldestFirst.push({
      level: entry.level,
      fromLevel: previousLevel,
      observedAt: new Date(Date.parse(entry.observed_at)).toISOString(),
    });
    previousLevel = entry.level;
  }
  return oldestFirst.reverse();
}
