import { describe, expect, it } from "vitest";

import { PHI_SURFACE_CARD, PHI_SURFACE_WASH } from "../../helpers/surface-presets";
import { isPhiTableSurfaceDrawable } from "./phi-table-surface";
import {
  PHI_TABLE_SURFACE_DEFAULT_COLOR,
  readPhiTableSurfaceChoice,
  writePhiTableSurfaceChoice,
} from "./phi-table-surface-choice";

describe("the Table's background field", () => {
  it("writes Theme as no key, None as null, Wash as the wash's values", () => {
    expect(writePhiTableSurfaceChoice("theme")).toBeUndefined();
    expect(writePhiTableSurfaceChoice("none")).toBeNull();
    expect(writePhiTableSurfaceChoice("wash")).toEqual(PHI_SURFACE_WASH);
  });

  it("writes Color as one ground colour with its opacity, a Surface a Table can draw", () => {
    const surface = writePhiTableSurfaceChoice("color", "rgba(10, 20, 30, 0.4)");
    expect(surface).toEqual({ background: { base: { kind: "color", color: "rgba(10, 20, 30, 0.4)" } } });
    expect(isPhiTableSurfaceDrawable(surface as never)).toBe(true);
    const first = writePhiTableSurfaceChoice("color");
    expect(first).toEqual({ background: { base: { kind: "color", color: PHI_TABLE_SURFACE_DEFAULT_COLOR } } });
    expect(isPhiTableSurfaceDrawable(first as never)).toBe(true);
  });

  it("reads each stored ground back as its option", () => {
    expect(readPhiTableSurfaceChoice(undefined)).toEqual({ choice: "theme" });
    expect(readPhiTableSurfaceChoice(null)).toEqual({ choice: "none" });
    expect(readPhiTableSurfaceChoice(PHI_SURFACE_WASH)).toEqual({ choice: "wash" });
    expect(readPhiTableSurfaceChoice(writePhiTableSurfaceChoice("wash"))).toEqual({ choice: "wash" });
    expect(readPhiTableSurfaceChoice(writePhiTableSurfaceChoice("color", "rgba(1, 2, 3, 0.5)"))).toEqual({
      choice: "color",
      color: "rgba(1, 2, 3, 0.5)",
    });
  });

  it("shows a Surface that is none of the four as such and does not take it for a colour", () => {
    expect(readPhiTableSurfaceChoice(PHI_SURFACE_CARD)).toEqual({ choice: "other" });
    expect(readPhiTableSurfaceChoice({ background: { base: { kind: "color", color: "#fff" } }, shadow: "soft" })).toEqual({ choice: "other" });
    expect(readPhiTableSurfaceChoice({ background: { base: { kind: "image" } } })).toEqual({ choice: "other" });
    expect(readPhiTableSurfaceChoice("card")).toEqual({ choice: "other" });
  });
});
