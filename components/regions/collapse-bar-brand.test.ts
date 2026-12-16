import { describe, expect, it, vi } from "vitest";

import { PhiCmsFlags } from "../../constants/phi-cms";
import { isPhiConfigError } from "../widgets/config/strict-config-reader";

vi.mock("../../server-helpers/brand-logo-alt", () => ({ translatePhiBrandLogoAlt: async () => "Logo" }));

import { resolvePhiCmsSiderCollapseBarBrands } from "./collapse-bar-brand";

const runtime = { site: { siteKey: "s", publicUrl: null }, locale: "en" } as never;
const flags = PhiCmsFlags.Sticky | PhiCmsFlags.FullHeight | PhiCmsFlags.Collapsible;

describe("the Siders' collapse bar Brands of a render", () => {
  it("carries each Sider's own distance, base where it states none", async () => {
    const result = await resolvePhiCmsSiderCollapseBarBrands(
      [
        { regionKey: "sider_left", config: { flags, collapseBarBrand: "logo", collapseBarBrandInset: "xl" } },
        { regionKey: "sider_right", config: { flags, collapseBarBrand: "logo" } },
      ],
      runtime,
      null,
    );
    expect(result.brands.sider_left?.inset).toBe("xl");
    expect(result.brands.sider_right?.inset).toBe("base");
  });

  it("says a distance that is no step in the Region's place", async () => {
    const result = await resolvePhiCmsSiderCollapseBarBrands(
      [{ regionKey: "sider_left", config: { flags, collapseBarBrand: "logo", collapseBarBrandInset: "huge" } as never }],
      runtime,
      null,
    );
    expect(result.brands.sider_left).toBeUndefined();
    expect(isPhiConfigError(result.failures.sider_left)).toBe(true);
  });
});
