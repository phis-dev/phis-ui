import { describe, expect, it } from "vitest";

import { PhiCmsFlags } from "../constants/phi-cms";
import { isPhiConfigError } from "../components/widgets/config/strict-config-reader";
import { phiCmsRegionHasCollapseBar, readPhiCmsRegionCollapseBarBrand } from "./region-collapse-bar-brand";

/*
 * What a Sider's collapse bar shows of the Brand is the Region's own setting, a text beside its flags
 * (SHELL.md "Brand in the Sider's collapse bar").
 */
const collapsible = PhiCmsFlags.Sticky | PhiCmsFlags.FullHeight | PhiCmsFlags.Collapsible;

describe("the Sider's collapse bar Brand", () => {
  it("is off unless it is stated, so a Sider that never said one looks as it always did", () => {
    expect(readPhiCmsRegionCollapseBarBrand("sider_left", { flags: collapsible })).toBe("none");
    expect(readPhiCmsRegionCollapseBarBrand("sider_left", undefined)).toBe("none");
    expect(readPhiCmsRegionCollapseBarBrand("sider_left", { flags: collapsible, collapseBarBrand: "none" })).toBe("none");
  });

  it("reads each of the Brand Widget's modes on both Siders", () => {
    for (const mode of ["logo", "wordmark", "lockup"] as const) {
      expect(readPhiCmsRegionCollapseBarBrand("sider_left", { flags: collapsible, collapseBarBrand: mode })).toBe(mode);
      expect(readPhiCmsRegionCollapseBarBrand("sider_right", { flags: collapsible, collapseBarBrand: mode })).toBe(mode);
    }
  });

  it("refuses a value of the wrong kind rather than showing no Brand", () => {
    for (const value of [true, 1, "banner", ["logo"]]) {
      let thrown: unknown;
      try {
        readPhiCmsRegionCollapseBarBrand("sider_left", { flags: collapsible, collapseBarBrand: value } as never);
      } catch (error) {
        thrown = error;
      }
      expect(isPhiConfigError(thrown)).toBe(true);
    }
  });

  it("is a Sider's alone, and only where the Sider folds, which is what has a bar", () => {
    expect(readPhiCmsRegionCollapseBarBrand("header_main", { flags: collapsible, collapseBarBrand: "logo" })).toBe("none");
    expect(readPhiCmsRegionCollapseBarBrand("sider_left", { flags: PhiCmsFlags.Sticky, collapseBarBrand: "logo" })).toBe("none");
    expect(phiCmsRegionHasCollapseBar("sider_left", { flags: collapsible })).toBe(true);
    expect(phiCmsRegionHasCollapseBar("sider_left", { flags: PhiCmsFlags.Sticky })).toBe(false);
    expect(phiCmsRegionHasCollapseBar("content", { flags: collapsible })).toBe(false);
  });
});
