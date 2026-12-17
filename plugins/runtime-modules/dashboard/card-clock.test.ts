import { describe, expect, it } from "vitest";

import {
  PHI_DASHBOARD_CLOCK_BACKOFF_CEILING_MS,
  readPhiDashboardCardDelay,
  readPhiDashboardCardInterval,
  readPhiDashboardCardStagger,
} from "./card-clock";

describe("the Dashboard clock", () => {
  it("asks a card with no staleness once", () => {
    expect(readPhiDashboardCardInterval(undefined, 0)).toBeNull();
  });

  it("never asks under the floor, however short the declaration", () => {
    expect(readPhiDashboardCardInterval(5, 0)).toBe(60_000);
    expect(readPhiDashboardCardInterval(300, 0)).toBe(300_000);
  });

  it("backs off after each failure in a row, up to a ceiling, and never below what was declared", () => {
    expect(readPhiDashboardCardInterval(300, 1)).toBe(600_000);
    expect(readPhiDashboardCardInterval(300, 2)).toBe(PHI_DASHBOARD_CLOCK_BACKOFF_CEILING_MS);
    expect(readPhiDashboardCardInterval(300, 9)).toBe(PHI_DASHBOARD_CLOCK_BACKOFF_CEILING_MS);
    expect(readPhiDashboardCardInterval(3_600, 3)).toBe(3_600_000);
  });

  it("spreads cards by their place in the list", () => {
    expect(readPhiDashboardCardStagger(0)).toBe(0);
    expect(readPhiDashboardCardStagger(2)).toBeGreaterThan(readPhiDashboardCardStagger(1));
    expect(readPhiDashboardCardStagger(8)).toBe(0);
  });

  it("is due once the interval has passed since the answer, behind its stagger", () => {
    expect(readPhiDashboardCardDelay({ now: 100_000, answeredAt: 100_000, interval: 300_000, index: 0 })).toBe(300_000);
    expect(readPhiDashboardCardDelay({ now: 500_000, answeredAt: 100_000, interval: 300_000, index: 0 })).toBe(0);
    expect(readPhiDashboardCardDelay({ now: 100_000, answeredAt: 100_000, interval: 300_000, index: 1 }))
      .toBe(300_000 + readPhiDashboardCardStagger(1));
  });
});
