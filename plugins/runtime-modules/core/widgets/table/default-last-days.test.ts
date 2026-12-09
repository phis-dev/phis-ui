import { describe, expect, it } from "vitest";

import { resolvePhiTableLastDays } from "./default-last-days";
import { parsePhiTableWidgetConfig } from "./config";

describe("resolvePhiTableLastDays", () => {
  it("holds today and the days before it", () => {
    expect(resolvePhiTableLastDays(3, "UTC", new Date("2026-12-09T12:00:00Z"))).toEqual({ start: "2026-12-07", end: "2026-12-09" });
    expect(resolvePhiTableLastDays(1, "UTC", new Date("2026-12-09T12:00:00Z"))).toEqual({ start: "2026-12-09", end: "2026-12-09" });
  });

  it("counts days in the Site time zone at the day edge", () => {
    const at = new Date("2026-12-09T23:30:00Z");
    expect(resolvePhiTableLastDays(2, "UTC", at)).toEqual({ start: "2026-12-08", end: "2026-12-09" });
    expect(resolvePhiTableLastDays(2, "Europe/Zurich", at)).toEqual({ start: "2026-12-09", end: "2026-12-10" });
    expect(resolvePhiTableLastDays(2, "America/Los_Angeles", new Date("2026-12-10T05:00:00Z"))).toEqual({ start: "2026-12-08", end: "2026-12-09" });
  });

  it("crosses month and year ends", () => {
    expect(resolvePhiTableLastDays(7, "UTC", new Date("2027-01-03T10:00:00Z"))).toEqual({ start: "2026-12-28", end: "2027-01-03" });
  });
});

describe("dateRange defaultLastDays", () => {
  const read = (value: unknown) => parsePhiTableWidgetConfig({ features: { filters: [{ key: "d", type: "dateRange", label: "D", startKey: "from", endKey: "to", defaultLastDays: value }] } });
  it("reads a positive integer", () => {
    expect(read(3).features.filters).toMatchObject([{ defaultLastDays: 3 }]);
  });
  it("refuses anything else", () => {
    for (const bad of [0, -1, 1.5, "3"]) expect(() => read(bad)).toThrow();
  });
});
