import { readZoneWallTime } from "../../../../../helpers/zone-wall-time";

/**
 * The range a `dateRange` filter's `defaultLastDays` stands for: today in the Site's time zone and the
 * days before it, `days` in all -- start = today - (days - 1), end = today, both `YYYY-MM-DD`.
 */
export function resolvePhiTableLastDays(days: number, timeZone: string, now: Date = new Date()) {
  const today = readZoneWallTime(now.toISOString(), timeZone).isoDate;
  const [year, month, day] = today.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, day - (days - 1))).toISOString().slice(0, 10);
  return { start, end: today };
}
