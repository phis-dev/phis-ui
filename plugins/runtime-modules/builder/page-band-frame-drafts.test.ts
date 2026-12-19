import { describe, expect, it } from "vitest";

import type { PhiCmsPageBandFrame } from "../../../types/cms-presets";
import { readPhiBuilderShellPageBandFrame, resolvePhiBuilderPageBandFrame } from "./page-band-frame-drafts";

const shell = { surface: { shadow: "soft" }, inset: { top: "sm", inline: "base" } } as unknown as PhiCmsPageBandFrame;

/* The Builder's canvases draw a Page band's frame from the drafts, and a value they cannot read as none. */
describe("the Builder's Page band frames", () => {
  it("reads the Shell's frame and draws none for one it cannot read", () => {
    expect(readPhiBuilderShellPageBandFrame("header_main", { pageBandFrame: shell })?.inset).toEqual({ top: "sm", inline: "base" });
    expect(readPhiBuilderShellPageBandFrame("footer_main", {})).toBeNull();
    expect(readPhiBuilderShellPageBandFrame("header_main", { pageBandFrame: "none" })).toBeNull();
  });

  it("puts the band's own switch over the Shell's frame", () => {
    expect(resolvePhiBuilderPageBandFrame("header_bottom", {}, shell)).toBe(shell);
    expect(resolvePhiBuilderPageBandFrame("header_bottom", { bandFrame: "none" }, shell)).toBeNull();
    expect(resolvePhiBuilderPageBandFrame("footer_top", { bandFrame: { surface: { tone: "dark" } } }, shell)?.inset)
      .toEqual({ top: "sm", inline: "base" });
    expect(resolvePhiBuilderPageBandFrame("header_bottom", { bandFrame: 3 }, shell)).toBeNull();
  });
});
