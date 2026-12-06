import { createPhiModuleScopedKey } from "../constants/runtime-module-ownership";
import type { PhiCalendarAdapterKey } from "./calendar";

/**
 * The Core calendar system's adapter key, apart from the calendar contract.
 *
 * The shared Client manifest names the Gregorian adapter on every page, and while the key lived in
 * `calendar.ts` it brought the calendar validators and tag readers into pages that show no calendar.
 */
export const PHI_GREGORY_CALENDAR_ADAPTER_KEY =
  createPhiModuleScopedKey("calendars", "gregory") satisfies PhiCalendarAdapterKey;

/**
 * Whether a value is a calendar adapter's key, `<package>/calendars/<id>` or
 * `<package>/modules/<module>/calendars/<id>`. Here rather than in `calendar.ts` for the same reason as
 * the key: a Form field's config reader and the preset Form checks read a key and nothing else of the
 * calendar contract.
 */
export function isPhiCalendarAdapterKey(value: unknown): value is PhiCalendarAdapterKey {
  return typeof value === "string" && /^@[^/]+\/[^/]+(?:\/modules\/[^/]+)?\/calendars\/[^/]+$/.test(value);
}
