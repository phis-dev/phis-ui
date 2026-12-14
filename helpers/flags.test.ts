import { describe, expect, it } from "vitest";

import { PhiCmsFlags } from "../constants/phi-cms";
import { hasPhiConfigFlag, withPhiConfigFlag } from "./flags";

describe("withPhiConfigFlag", () => {
  it("sets the Collapsible bit and keeps the other flags and fields", () => {
    const config = { flags: PhiCmsFlags.FullHeight, collapseBarBrand: "logo" };
    const next = withPhiConfigFlag(config, PhiCmsFlags.Collapsible, true);
    expect(next.flags).toBe(PhiCmsFlags.FullHeight | PhiCmsFlags.Collapsible);
    expect(next.collapseBarBrand).toBe("logo");
    expect(hasPhiConfigFlag(next, PhiCmsFlags.Collapsible)).toBe(true);
    expect(hasPhiConfigFlag(next, PhiCmsFlags.FullHeight)).toBe(true);
    expect(config.flags).toBe(PhiCmsFlags.FullHeight);
  });

  it("clears only that bit", () => {
    const next = withPhiConfigFlag({ flags: PhiCmsFlags.FullHeight | PhiCmsFlags.Collapsible }, PhiCmsFlags.Collapsible, false);
    expect(next.flags).toBe(PhiCmsFlags.FullHeight);
    expect(hasPhiConfigFlag(next, PhiCmsFlags.Collapsible)).toBe(false);
  });

  it("starts from no flags for an absent config, and refuses a broken one", () => {
    expect(withPhiConfigFlag(null, PhiCmsFlags.Collapsible, true).flags).toBe(PhiCmsFlags.Collapsible);
    expect(withPhiConfigFlag(undefined, PhiCmsFlags.Collapsible, false).flags).toBe(0);
    expect(() => withPhiConfigFlag({ flags: "x" }, PhiCmsFlags.Collapsible, true)).toThrow();
  });
});
