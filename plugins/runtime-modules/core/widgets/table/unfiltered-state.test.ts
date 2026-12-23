import { describe, expect, it } from "vitest";

import { collectPhiConfigTexts } from "../../../../../helpers/config-text-fields";
import { PHI_TABLE_WIDGET_DEFINITION, parsePhiTableWidgetConfig } from "./config";
import { isTableRequiredFilterMissing } from "./reader-query";

/* `presentation.emptyState.unfiltered`: what an empty Table says while a filter it needs holds nothing. */

const unfiltered = { filterKeys: ["keyId"], title: "Select a key", description: "Its devices show here." };
const parse = (value: unknown) =>
  parsePhiTableWidgetConfig({ presentation: { emptyState: { title: "No devices", unfiltered: value } } });

describe("a Table's unfiltered empty state", () => {
  it("is read as stated and refused without its keys or title", () => {
    expect(parse(unfiltered).presentation.emptyState?.unfiltered).toEqual(unfiltered);
    expect(() => parse({ title: "Select a key" })).toThrow(/filterKeys/u);
    expect(() => parse({ filterKeys: [], title: "Select a key" })).toThrow(/filterKeys/u);
    expect(() => parse({ filterKeys: ["keyId"] })).toThrow(/title/u);
  });

  it("is read by the text pass as the other empty words are", () => {
    const texts = collectPhiConfigTexts(PHI_TABLE_WIDGET_DEFINITION.fields, { presentation: { emptyState: { unfiltered } } });
    expect(texts.map((text) => text.text)).toEqual(expect.arrayContaining(["Select a key", "Its devices show here."]));
  });

  it("applies while a named filter holds no value", () => {
    expect(isTableRequiredFilterMissing(["keyId"], {})).toBe(true);
    expect(isTableRequiredFilterMissing(["keyId"], { filters: { keyId: "" } })).toBe(true);
    expect(isTableRequiredFilterMissing(["keyId"], { filters: { keyId: "7" } })).toBe(false);
    expect(isTableRequiredFilterMissing(["keyId"], {}, { keyId: "7" })).toBe(false);
  });
});
