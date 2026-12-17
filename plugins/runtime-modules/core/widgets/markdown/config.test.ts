import { describe, expect, it } from "vitest";

import { isPhiConfigError } from "../../../../../components/widgets/config/strict-config-reader";
import { PHI_MARKDOWN_WIDGET_DEFINITION, parsePhiCmsMarkdownWidgetConfig } from "./config";

describe("the Markdown Widget's codeCopy", () => {
  it("is on by default and edited as a boolean field", () => {
    expect(PHI_MARKDOWN_WIDGET_DEFINITION.defaultConfig.codeCopy).toBe(true);
    expect(PHI_MARKDOWN_WIDGET_DEFINITION.fields.find((field) => field.key === "codeCopy")).toMatchObject({ type: "boolean" });
  });

  it("reads a boolean and leaves absent absent", () => {
    expect(parsePhiCmsMarkdownWidgetConfig({ codeCopy: false }).codeCopy).toBe(false);
    expect(parsePhiCmsMarkdownWidgetConfig({}).codeCopy).toBeUndefined();
  });

  it("refuses a value of another type", () => {
    for (const value of ["yes", 1]) {
      try {
        parsePhiCmsMarkdownWidgetConfig({ codeCopy: value });
        throw new Error("not refused");
      } catch (error) {
        expect(isPhiConfigError(error)).toBe(true);
      }
    }
  });
});
