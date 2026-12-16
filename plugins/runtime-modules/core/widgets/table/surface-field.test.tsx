import { describe, expect, it } from "vitest";

import { PHI_TABLE_WIDGET_DEFINITION } from "./config";

describe("the Table Widget's background field", () => {
  it("is the table-surface field of presentation.surface, with its five options in order", () => {
    const field = PHI_TABLE_WIDGET_DEFINITION.fields.find((entry) => entry.key === "presentation.surface");
    expect(field?.type).toBe("table-surface");
    expect(field?.type === "table-surface" && field.options.map((option) => option.value)).toEqual(["theme", "none", "wash", "color", "other"]);
  });
});
