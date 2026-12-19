import { describe, expect, it } from "vitest";

import { isPhiConfigError } from "../components/widgets/config/strict-config-reader";
import { PhiCmsRegionType } from "../constants/phi-cms";
import type { PhiCmsPageBandFrame } from "../types/cms-presets";
import {
  readPhiCmsRegionBandFrame,
  readPhiCmsRegionPageBandFrame,
  resolvePhiCmsPageBandFrame,
  resolvePhiCmsRegionBandFrame,
} from "./region-band-frame";

/*
 * The frame a Page band stands in (SHELL.md "The Shell's frame for a Page band"): the Shell states a
 * default on its main band, the Page takes it, turns it off, or states its own.
 */
const card = { background: { base: { kind: "color", color: "#ffffff" } }, shadow: "soft" } as const;
const shellFrame = {
  surface: card,
  inset: { top: "sm", inline: "base" },
  minHeight: 56,
} as unknown as PhiCmsPageBandFrame;

function thrown(run: () => unknown) {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("the Shell's frame for a Page band", () => {
  it("is read on header_main and footer_main", () => {
    const frame = readPhiCmsRegionPageBandFrame("header_main", { pageBandFrame: shellFrame });
    expect(frame?.inset).toEqual({ top: "sm", inline: "base" });
    expect(frame?.minHeight).toBe(56);
    expect(frame?.surface.shadow).toBe("soft");
    expect(readPhiCmsRegionPageBandFrame("footer_main", {})).toBeUndefined();
  });

  it("is an error on any other Region, and for a value of the wrong shape", () => {
    expect(isPhiConfigError(thrown(() => readPhiCmsRegionPageBandFrame("header_bottom", { pageBandFrame: shellFrame })))).toBe(true);
    expect(isPhiConfigError(thrown(() => readPhiCmsRegionPageBandFrame("header_main", { pageBandFrame: "none" })))).toBe(true);
    expect(isPhiConfigError(thrown(() => readPhiCmsRegionPageBandFrame("header_main", { pageBandFrame: { inset: {} } })))).toBe(true);
    expect(isPhiConfigError(thrown(() => readPhiCmsRegionPageBandFrame("header_main", {
      pageBandFrame: { surface: card, inset: { top: "huge" } },
    })))).toBe(true);
    expect(isPhiConfigError(thrown(() => readPhiCmsRegionPageBandFrame("header_main", {
      pageBandFrame: { surface: card, minHeight: -1 },
    })))).toBe(true);
  });
});

describe("the Page's switch", () => {
  it("tells absent from off", () => {
    expect(readPhiCmsRegionBandFrame("header_bottom", {})).toBeUndefined();
    expect(readPhiCmsRegionBandFrame("footer_top", { bandFrame: "none" })).toBe("none");
    const own = readPhiCmsRegionBandFrame("header_bottom", { bandFrame: { surface: card } });
    expect(own === "none" ? null : own?.surface.shadow).toBe("soft");
    expect(own === "none" ? null : own?.inset).toBeUndefined();
  });

  it("is an error on any other Region, and for a value of the wrong shape", () => {
    expect(isPhiConfigError(thrown(() => readPhiCmsRegionBandFrame("content", { bandFrame: "none" })))).toBe(true);
    expect(isPhiConfigError(thrown(() => readPhiCmsRegionBandFrame("header_bottom", { bandFrame: "off" })))).toBe(true);
    expect(isPhiConfigError(thrown(() => readPhiCmsRegionBandFrame("header_bottom", { bandFrame: true })))).toBe(true);
  });
});

describe("the frame a band is drawn with", () => {
  const own = { surface: { tone: "dark" }, inset: { top: "none" } } as PhiCmsPageBandFrame;

  it("is the Shell's where the Page states nothing, none where either says so", () => {
    expect(resolvePhiCmsPageBandFrame(shellFrame, undefined)).toBe(shellFrame);
    expect(resolvePhiCmsPageBandFrame(null, undefined)).toBeNull();
    expect(resolvePhiCmsPageBandFrame(shellFrame, "none")).toBeNull();
  });

  it("takes the Page's own look and inherits the inset sides and the minimum height it does not state", () => {
    expect(resolvePhiCmsPageBandFrame(shellFrame, own)).toEqual({
      surface: { tone: "dark" },
      inset: { top: "none", inline: "base" },
      minHeight: 56,
    });
    expect(resolvePhiCmsPageBandFrame(null, own)).toEqual(own);
  });

  it("finds the Shell's frame on the band's family and none where the Shell is not drawn", () => {
    const shellRegions = [
      { regionType: PhiCmsRegionType.HeaderMain, config: { pageBandFrame: shellFrame } },
      { regionType: PhiCmsRegionType.Footer, config: {} },
    ];
    expect(resolvePhiCmsRegionBandFrame("header_bottom", {}, shellRegions)?.minHeight).toBe(56);
    expect(resolvePhiCmsRegionBandFrame("footer_top", {}, shellRegions)).toBeNull();
    expect(resolvePhiCmsRegionBandFrame("header_bottom", {}, null)).toBeNull();
    expect(resolvePhiCmsRegionBandFrame("header_bottom", { bandFrame: own }, null)).toEqual(own);
    expect(resolvePhiCmsRegionBandFrame("content", {}, shellRegions)).toBeNull();
  });
});
