import { describe, expect, it } from "vitest";

import { buildPhiAuthGraceUntil, readPhiAuthGraceDay, shapePhiAuthFactorPolicyBody } from "./auth-grace-day";

const ZURICH = "Europe/Zurich";

describe("the grace deadline day", () => {

  it("is sent as midnight of the next day in the Site's zone", () => {
    expect(buildPhiAuthGraceUntil("2026-12-09", ZURICH)).toBe("2026-12-08T23:00:00.000Z");
    expect(buildPhiAuthGraceUntil("2026-07-09", ZURICH)).toBe("2026-07-08T22:00:00.000Z");
    expect(buildPhiAuthGraceUntil("2026-12-09", "UTC")).toBe("2026-12-09T00:00:00.000Z");
    expect(buildPhiAuthGraceUntil("2026-12-09", "America/New_York")).toBe("2026-12-09T05:00:00.000Z");
    expect(buildPhiAuthGraceUntil("2026-12-31", "UTC")).toBe("2026-12-31T00:00:00.000Z");
  });

  it("sends nothing for no day and leaves a malformed one to Core", () => {
    expect(buildPhiAuthGraceUntil("", ZURICH)).toBeNull();
    expect(buildPhiAuthGraceUntil(null, ZURICH)).toBeNull();
    expect(buildPhiAuthGraceUntil("soon", ZURICH)).toBe("soon");
  });

  it("follows the clock change in Zurich", () => {
    // 2026-03-29 spring forward (02:00 -> 03:00), 2026-10-25 fall back (03:00 -> 02:00).
    expect(buildPhiAuthGraceUntil("2026-03-29", ZURICH)).toBe("2026-03-28T23:00:00.000Z"); // 29 March 00:00 is CET
    expect(buildPhiAuthGraceUntil("2026-03-30", ZURICH)).toBe("2026-03-29T22:00:00.000Z"); // 30 March 00:00 is CEST
    expect(buildPhiAuthGraceUntil("2026-10-25", ZURICH)).toBe("2026-10-24T22:00:00.000Z"); // 25 Oct 00:00 is CEST
    expect(buildPhiAuthGraceUntil("2026-10-26", ZURICH)).toBe("2026-10-25T23:00:00.000Z"); // 26 Oct 00:00 is CET
  });

  it("reads midnight as the day before and any other instant as its own day", () => {
    expect(readPhiAuthGraceDay("2026-12-09T23:00:00.000Z", ZURICH)).toBe("2026-12-10");
    expect(readPhiAuthGraceDay("2026-12-10T10:30:00.000Z", ZURICH)).toBe("2026-12-10");
    expect(readPhiAuthGraceDay("2026-12-09T23:30:00Z", ZURICH)).toBe("2026-12-10");
    expect(readPhiAuthGraceDay(null, ZURICH)).toBeNull();
    expect(readPhiAuthGraceDay("nope", ZURICH)).toBeNull();
  });

  it("round-trips through the clock changes", () => {
    for (const day of ["2026-03-27", "2026-03-28", "2026-03-29", "2026-03-30", "2026-10-24", "2026-10-25", "2026-10-26", "2026-12-31"]) {
      expect(readPhiAuthGraceDay(buildPhiAuthGraceUntil(day, ZURICH), ZURICH)).toBe(day);
    }
  });

  it("shapes the policy: days to instants, `optional` to null with no day", () => {
    expect(shapePhiAuthFactorPolicyBody({
      staffRequirement: "strong-second-factor", staffGraceUntil: "2026-12-09",
      customersRequirement: "optional", customersGraceUntil: "2026-12-09",
      emailCode: true, recoveryCodes: true,
    }, ZURICH)).toEqual({
      staffRequirement: "strong-second-factor", staffGraceUntil: "2026-12-08T23:00:00.000Z",
      customersRequirement: null, customersGraceUntil: null,
      emailCode: true, recoveryCodes: true,
    });
  });

  it("sends a day that was never filled in as null", () => {
    expect(shapePhiAuthFactorPolicyBody({ staffRequirement: "second-factor", customersRequirement: "optional" }, ZURICH))
      .toEqual({ staffRequirement: "second-factor", staffGraceUntil: null, customersRequirement: null, customersGraceUntil: null });
  });
});
