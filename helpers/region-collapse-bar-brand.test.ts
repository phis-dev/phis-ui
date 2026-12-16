import { describe, expect, it } from "vitest";

import { PhiCmsFlags } from "../constants/phi-cms";
import { isPhiConfigError } from "../components/widgets/config/strict-config-reader";
import { phiCmsRegionHasCollapseBar, readPhiCmsRegionCollapseBarBrand, readPhiCmsRegionCollapseBarBrandInset } from "./region-collapse-bar-brand";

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

describe("the distance to the Sider's collapse bar Brand", () => {
  it("is base where it is not stated, and on a Region that has no bar", () => {
    expect(readPhiCmsRegionCollapseBarBrandInset("sider_left", { flags: collapsible })).toBe("base");
    expect(readPhiCmsRegionCollapseBarBrandInset("sider_left", undefined)).toBe("base");
    expect(readPhiCmsRegionCollapseBarBrandInset("content", { collapseBarBrandInset: "xl" })).toBe("base");
  });

  it("reads every step of the spacing scale on both Siders", () => {
    for (const step of ["none", "xxs", "xs", "sm", "base", "md", "lg", "xl", "xxl"] as const) {
      expect(readPhiCmsRegionCollapseBarBrandInset("sider_left", { collapseBarBrandInset: step })).toBe(step);
      expect(readPhiCmsRegionCollapseBarBrandInset("sider_right", { collapseBarBrandInset: step })).toBe(step);
    }
  });

  it("refuses a value that is no step rather than falling back", () => {
    for (const value of [true, 12, "huge", ["sm"]]) {
      let thrown: unknown;
      try {
        readPhiCmsRegionCollapseBarBrandInset("sider_left", { collapseBarBrandInset: value } as never);
      } catch (error) {
        thrown = error;
      }
      expect(isPhiConfigError(thrown)).toBe(true);
    }
  });
});
