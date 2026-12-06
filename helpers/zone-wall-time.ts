/*
 * The wall time an instant reads as in an IANA time zone, in parts: the day and the clock someone in that
 * zone sees. One formatter per zone, kept for the page's life.
 *
 * Internal: the calendar contract reads the day an event falls on with it (`types/calendar.ts`), and the
 * `datetime` field the time its picker shows (`components/forms/datetime-form-control.tsx`). No package
 * entry exports it.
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
