export interface PlayerSeriesResponse {
  generated_at: string;
  player_uuid: string;
  from: string;
  to: string;
  data_since: { activity: string; raids: string; war_points: string };
  days: PlayerSeriesDay[];
}

export interface PlayerSeriesDay {
  day: string;
  playtime_hours: number;
  wars: number;
  raids: number;
  war_points: number;
}

export function isPlayerSeriesResponse(value: unknown): value is PlayerSeriesResponse {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.generated_at === "string" &&
    typeof record.player_uuid === "string" &&
    typeof record.from === "string" &&
    typeof record.to === "string" &&
    typeof record.data_since === "object" &&
    record.data_since !== null &&
    Array.isArray(record.days) &&
    record.days.every(
      (day) =>
        typeof day === "object" &&
        day !== null &&
        typeof (day as Record<string, unknown>).day === "string" &&
        typeof (day as Record<string, unknown>).playtime_hours === "number" &&
        typeof (day as Record<string, unknown>).wars === "number" &&
        typeof (day as Record<string, unknown>).raids === "number" &&
        typeof (day as Record<string, unknown>).war_points === "number",
    )
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

export const SERIES_DAYS = 400;

export const TRACK_RANGE_DAYS: Readonly<Record<string, number>> = {
  "1w": 7,
  "1m": 30,
  "3m": 91,
  "6m": 182,
  all: SERIES_DAYS,
};

export function windowStart(to: string, days: number): string {
  return new Date(Date.parse(`${to}T00:00:00Z`) - (days - 1) * DAY_MS).toISOString().slice(0, 10);
}

export function trackWindow(
  series: Pick<PlayerSeriesResponse, "from" | "to">,
  range: string,
): { from: string; to: string } {
  const from = windowStart(series.to, TRACK_RANGE_DAYS[range]);
  return { from: from < series.from ? series.from : from, to: series.to };
}
