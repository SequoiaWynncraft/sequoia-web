const DATE_FORMAT = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function formatPostDate(instant: string): string {
  const time = Date.parse(instant);
  return Number.isNaN(time) ? "" : DATE_FORMAT.format(time);
}
