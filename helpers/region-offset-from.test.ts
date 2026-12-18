import { describe, expect, it } from "vitest";

import { isPhiConfigError } from "../components/widgets/config/strict-config-reader";
import { readPhiCmsRegionOffsetFrom } from "./region-offset-from";

/*
 * Where a sticky `header_bottom` counts its `offsetTop` from is the Region's own setting
 * (SHELL.md "`header_bottom` and `header_main`").
 */
describe("the header_bottom reference of offsetTop", () => {
  it("is the window where it is not stated", () => {
    expect(readPhiCmsRegionOffsetFrom("header_bottom", {})).toBe("window");
    expect(readPhiCmsRegionOffsetFrom("header_bottom", undefined)).toBe("window");
  });

  it("reads both modes", () => {
    expect(readPhiCmsRegionOffsetFrom("header_bottom", { offsetFrom: "window" })).toBe("window");
    expect(readPhiCmsRegionOffsetFrom("header_bottom", { offsetFrom: "header" })).toBe("header");
  });

  it("refuses a value of the wrong kind rather than choosing a reference", () => {
    for (const value of [true, 1, "main", ["header"]]) {
      let thrown: unknown;
      try {
        readPhiCmsRegionOffsetFrom("header_bottom", { offsetFrom: value });
      } catch (error) {
        thrown = error;
      }
      expect(isPhiConfigError(thrown)).toBe(true);
    }
  });

  it("is header_bottom's alone: every other Region reads the window and never looks at the field", () => {
    expect(readPhiCmsRegionOffsetFrom("header_main", { offsetFrom: "header" })).toBe("window");
    expect(readPhiCmsRegionOffsetFrom("sider_left", { offsetFrom: "bogus" })).toBe("window");
  });
});
