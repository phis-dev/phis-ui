import { readZoneWallTime } from "./zone-wall-time";

/*
 * The two-factor policy's grace deadline as a day.
 *
 * Core keeps `graceUntil` as an instant and enforces once it has passed. The form asks for a day: the
 * grace period lasts through that whole day in the Site's time zone, so the instant sent is 00:00 of the
 * next day there. Shown again, an instant at exactly local midnight is the day before (what this field
 * made), any other instant is the day it falls on (an older arbitrary value).
 */

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/u;
const DAY_MS = 86_400_000;

/** A wall time as if it were UTC, to compare two readings of the same zone by their difference. */
function wallAsUtc(time: number, timeZone: string) {
  const { isoDate, isoTime } = readZoneWallTime(new Date(time).toISOString(), timeZone);
  return Date.parse(`${isoDate}T${isoTime}Z`);
}

function addDays(isoDate: string, days: number) {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The day a held instant reads as in the form, or null for no or an unreadable instant. */
export function readPhiAuthGraceDay(instant: unknown, timeZone: string): string | null {
  if (typeof instant !== "string" || !instant.trim()) return null;
  const time = Date.parse(instant);
  if (!Number.isFinite(time)) return null;
  const { isoDate, isoTime } = readZoneWallTime(new Date(time).toISOString(), timeZone);
  return isoTime === "00:00:00" ? addDays(isoDate, -1) : isoDate;
}

/**
 * The instant (ISO, UTC `Z`) of 00:00 on the day after `day` in `timeZone`; null for no day. A value that
 * is no `YYYY-MM-DD` day is returned as it is, for Core to refuse. Where midnight does not exist (a clock
 * that skips it), the first instant of that day.
 */
export function buildPhiAuthGraceUntil(day: unknown, timeZone: string): string | null {
  if (day === null || day === undefined) return null;
  if (typeof day !== "string") return day as never;
  if (!day.trim()) return null;
  if (!DAY.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) return day;
  const next = addDays(day, 1);
  const wall = Date.parse(`${next}T00:00:00Z`);
  // The zone's offsets a day before and after the wanted midnight; one of them is the one in force then.
  const candidates = [-1, 1].map((step) => {
    const probe = wall + step * DAY_MS;
    return wall - (wallAsUtc(probe, timeZone) - probe);
  });
  const exact = candidates.filter((candidate) => wallAsUtc(candidate, timeZone) === wall);
  const picked = exact.length > 0 ? Math.min(...exact) : Math.max(...candidates);
  return new Date(picked).toISOString();
}

/** The Form's submitted values with `graceUntil` turned from a day to the instant Core takes. */
export function shapePhiAuthFactorPolicyBody(body: Record<string, unknown>, timeZone: string): Record<string, unknown> {
  if (!("graceUntil" in body)) return body;
  return { ...body, graceUntil: buildPhiAuthGraceUntil(body.graceUntil, timeZone) };
}
