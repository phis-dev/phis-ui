import { readZoneDayStart, readZoneWallTime } from "./zone-wall-time";

/*
 * The two-factor policy's grace deadline as a day.
 *
 * Core keeps each `GraceUntil` as an instant and enforces once it has passed. The form asks for the day the
 * requirement applies from: the instant sent is 00:00 of that day in the Site's time zone, so a day of
 * today binds every sign-in from now on. Shown again, an instant reads as the day it falls on.
 */

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/u;

/** The day a held instant reads as in the form, or null for no or an unreadable instant. */
export function readPhiAuthGraceDay(instant: unknown, timeZone: string): string | null {
  if (typeof instant !== "string" || !instant.trim()) return null;
  const time = Date.parse(instant);
  if (!Number.isFinite(time)) return null;
  return readZoneWallTime(new Date(time).toISOString(), timeZone).isoDate;
}

/**
 * The instant (ISO, UTC `Z`) of 00:00 on `day` in `timeZone`; null for no day. A value that
 * is no `YYYY-MM-DD` day is returned as it is, for Core to refuse. Where midnight does not exist (a clock
 * that skips it), the first instant of that day.
 */
export function buildPhiAuthGraceUntil(day: unknown, timeZone: string): string | null {
  if (day === null || day === undefined) return null;
  if (typeof day !== "string") return day as never;
  if (!day.trim()) return null;
  if (!DAY.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) return day;
  return readZoneDayStart(day, timeZone);
}

/**
 * The policy Form's values as Core's `admin/factor-policy` takes them: the select's `optional` is no
 * requirement (`null`), and each day becomes the instant it starts, `null` where nothing is required.
 */
export function shapePhiAuthFactorPolicyBody(body: Record<string, unknown>, timeZone: string): Record<string, unknown> {
  const shaped = { ...body };
  for (const audience of ["staff", "customers"] as const) {
    const requirement = body[`${audience}Requirement`] === "optional" ? null : body[`${audience}Requirement`];
    if (requirement === undefined) continue;
    shaped[`${audience}Requirement`] = requirement;
    shaped[`${audience}GraceUntil`] = requirement === null
      ? null
      : buildPhiAuthGraceUntil(body[`${audience}GraceUntil`], timeZone);
  }
  return shaped;
}
