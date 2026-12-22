/*
 * The wall time an instant reads as in an IANA time zone, in parts: the day and the clock someone in that
 * zone sees. One formatter per zone, kept for the page's life.
 *
 * Internal: the calendar contract reads the day an event falls on with it (`types/calendar.ts`), and the
 * `datetime` field the time its picker shows (`components/forms/datetime-form-control.tsx`); a day is turned
 * into the instant it starts at where Core is asked for an instant. No package entry exports it.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();

export type ZoneWallTime = {
  /** `YYYY-MM-DD` */
  isoDate: string;
  /** `HH:mm:ss`, 00 to 23 hours */
  isoTime: string;
};

export function readZoneWallTime(instant: string, timeZone: string): ZoneWallTime {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(timeZone, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map((part) => [part.type, part.value]));
  return {
    isoDate: `${parts.year}-${parts.month}-${parts.day}`,
    isoTime: `${parts.hour}:${parts.minute}:${parts.second}`,
  };
}

const DAY_MS = 86_400_000;

/** A wall time as if it were UTC, to compare two readings of the same zone by their difference. */
function wallAsUtc(time: number, timeZone: string) {
  const { isoDate, isoTime } = readZoneWallTime(new Date(time).toISOString(), timeZone);
  return Date.parse(`${isoDate}T${isoTime}Z`);
}

/**
 * The instant (ISO, UTC `Z`) of 00:00 on `day` (`YYYY-MM-DD`) in `timeZone`. Where midnight does not exist
 * (a clock that skips it), the first instant of that day.
 */
export function readZoneDayStart(day: string, timeZone: string): string {
  const wall = Date.parse(`${day}T00:00:00Z`);
  // The zone's offsets a day before and after the wanted midnight; one of them is the one in force then.
  const candidates = [-1, 1].map((step) => {
    const probe = wall + step * DAY_MS;
    return wall - (wallAsUtc(probe, timeZone) - probe);
  });
  const exact = candidates.filter((candidate) => wallAsUtc(candidate, timeZone) === wall);
  const picked = exact.length > 0 ? Math.min(...exact) : Math.max(...candidates);
  return new Date(picked).toISOString();
}
