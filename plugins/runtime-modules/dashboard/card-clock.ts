import { PHI_DASHBOARD_CARD_STALENESS_FLOOR_SECONDS } from "../../../types/dashboard-cards";

/**
 * The Dashboard's clock, as arithmetic (DASHBOARD.md section 4). The Controller that owns the timers is
 * `use-dashboard-card-clock.ts`; what it decides is decided here, where a test can read it.
 */

/** Cards are spread over this many steps after their first interval, so twelve do not strike together. */
const STAGGER_SLOTS = 8;
const STAGGER_STEP_MS = 1_500;

/** A card that keeps failing is asked no less often than this, however long its backoff would grow. */
export const PHI_DASHBOARD_CLOCK_BACKOFF_CEILING_MS = 15 * 60_000;

/**
 * How long after its last answer a card is asked again, or `null` where it declared no staleness and is
 * asked once. Never under the floor; doubled for every failure in a row, up to the ceiling.
 */
export function readPhiDashboardCardInterval(stalenessSeconds: number | undefined, failures: number): number | null {
  if (stalenessSeconds === undefined) {
    return null;
  }
  const declared = Math.max(stalenessSeconds, PHI_DASHBOARD_CARD_STALENESS_FLOOR_SECONDS) * 1_000;
  return Math.min(declared * 2 ** Math.max(0, failures), Math.max(declared, PHI_DASHBOARD_CLOCK_BACKOFF_CEILING_MS));
}

/** A card's offset behind the others, fixed by its place in the list so it does not move between renders. */
export function readPhiDashboardCardStagger(index: number): number {
  return (index % STAGGER_SLOTS) * STAGGER_STEP_MS;
}

/**
 * When a card with an answer of `answeredAt` is next due, in milliseconds from `now`: the interval after
 * the answer, and not before it was asked for.
 */
export function readPhiDashboardCardDelay(input: {
  now: number;
  answeredAt: number;
  interval: number;
  index: number;
}): number {
  return Math.max(0, input.answeredAt + input.interval - input.now) + readPhiDashboardCardStagger(input.index);
}
