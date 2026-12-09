import { describe, expect, it } from "vitest";

import { validatePhiTableWidgetBinding } from "../../../../../helpers/table-widget-binding";
import type { PhiTableProviderResourceDescriptor } from "../../../../../types/table-widget";
import { PHI_TABLE_WIDGET_DEFINITION, parsePhiTableWidgetConfig } from "./config";

/* A column's row hint: the (i) after the value, its text from another field of the row (TABLES.md, "Columns"). */

const resource: PhiTableProviderResourceDescriptor = {
  resourceKey: "access",
  title: "Access",
  rowIdentityPath: "key",
  fields: [
    { key: "key", title: "Key", type: "string", required: true },
    { key: "ladderLabel", title: "Role", type: "string" },
    { key: "ladder", title: "Role key", type: "string" },
    { key: "level", title: "Level", type: "number" },
  ],
  query: { search: false, sorting: "single", pagination: "offset", total: true },
};

const parse = (info: unknown) => parsePhiTableWidgetConfig({
  presentation: { columns: [{ key: "role", title: "Role", fieldKey: "ladderLabel", info }] },
});

describe("a Table column's row hint", () => {
  it("is read as the field it takes its text from, and is absent where the column has none", () => {
    expect(parse({ fieldKey: "ladder" }).presentation.columns[0]!.info).toEqual({ fieldKey: "ladder" });
    expect(parse(undefined).presentation.columns[0]!.info).toBeUndefined();
  });

  it("refuses what it cannot read rather than drawing nothing", () => {
    expect(() => parse("ladder")).toThrow(/info/u);
    expect(() => parse({})).toThrow(/info\.fieldKey/u);
    expect(() => parse({ fieldKey: 3 })).toThrow(/info\.fieldKey/u);
  });

  it("is held to a declared text field of the resource where the config is made", () => {
    expect(validatePhiTableWidgetBinding(parse({ fieldKey: "ladder" }), resource)).toEqual([]);
    expect(validatePhiTableWidgetBinding(parse({ fieldKey: "missing" }), resource))
      .toEqual(['Table column "role" hint references undeclared field "missing".']);
    expect(validatePhiTableWidgetBinding(parse({ fieldKey: "level" }), resource))
      .toEqual(['Table column "role" hint field "level" must be a string field.']);
  });

  it("is offered in the Inspector", () => {
    const columns = PHI_TABLE_WIDGET_DEFINITION.fields.find((field) => field.key === "presentation.columns");
    if (columns?.type !== "collection") throw new Error("The Table has no columns collection.");
    expect(columns.itemFields.map((field) => field.key)).toContain("info.fieldKey");
  });
});
