import { describe, expect, it } from "vitest";

import type { PhiTableFilterDefinition } from "../../../../../types/table-widget";
import { parsePhiTableWidgetConfig } from "./config";
import { isTableQueryNarrowedByReader, isTableQueryNarrowedSinceOpened } from "./reader-query";

const filters: PhiTableFilterDefinition[] = [
  { key: "status", label: "Status", type: "select", options: [{ label: "Open", value: "open" }] },
  { key: "tags", label: "Tags", type: "select", multiple: true },
  { key: "name", label: "Name", type: "text" },
  { key: "on", label: "On", type: "date" },
  { key: "archived", label: "Archived", type: "boolean", control: "switch" },
  { key: "created", label: "Created", type: "dateRange", startKey: "createdFrom", endKey: "createdTo" },
];

describe("isTableQueryNarrowedByReader", () => {
  it("is false for a query that carries nothing of the reader's", () => {
    expect(isTableQueryNarrowedByReader(filters, {})).toBe(false);
    expect(isTableQueryNarrowedByReader(undefined, { search: "" })).toBe(false);
    expect(isTableQueryNarrowedByReader(filters, { search: "   ", filters: { status: "", tags: [], name: "  ", archived: null } }))
      .toBe(false);
  });

  it("counts a search text, with or without filters of its own", () => {
    expect(isTableQueryNarrowedByReader(undefined, { search: "abc" })).toBe(true);
  });

  it("counts a filter of the Table's own that holds a value, a default and false included", () => {
    expect(isTableQueryNarrowedByReader(filters, { filters: { status: "open" } })).toBe(true);
    expect(isTableQueryNarrowedByReader(filters, { filters: { status: 7 } })).toBe(true);
    expect(isTableQueryNarrowedByReader(filters, { filters: { tags: ["a"] } })).toBe(true);
    expect(isTableQueryNarrowedByReader(filters, { filters: { name: "x" } })).toBe(true);
    expect(isTableQueryNarrowedByReader(filters, { filters: { on: "2026-01-01" } })).toBe(true);
    expect(isTableQueryNarrowedByReader(filters, { filters: { archived: false } })).toBe(true);
    expect(isTableQueryNarrowedByReader(filters, { filters: { createdTo: "2026-01-01" } })).toBe(true);
  });

  it("does not count a key set by signal that is none of the Table's filters", () => {
    // The devices of a key: the key comes from a selection above, there is nothing here to adjust.
    expect(isTableQueryNarrowedByReader([], { filters: { keyId: "k1" } })).toBe(false);
    expect(isTableQueryNarrowedByReader(filters, { filters: { keyId: "k1" } })).toBe(false);
  });

  it("does not count a key the Page pins", () => {
    expect(isTableQueryNarrowedByReader(filters, { filters: { status: "open" } }, { status: "open" })).toBe(false);
    expect(isTableQueryNarrowedByReader(filters, { filters: { status: "open", name: "x" } }, { status: "open" })).toBe(true);
  });
});

describe("isTableQueryNarrowedSinceOpened", () => {
  const opened = { status: "open" };

  it("is false for the filters the Table opened with, and for a filter cleared since", () => {
    expect(isTableQueryNarrowedSinceOpened(filters, { search: "", filters: { status: "open" } }, opened)).toBe(false);
    expect(isTableQueryNarrowedSinceOpened(filters, { filters: { status: "" } }, opened)).toBe(false);
  });

  it("is true for a search term and for another filter value", () => {
    expect(isTableQueryNarrowedSinceOpened(filters, { search: "abc", filters: opened }, opened)).toBe(true);
    expect(isTableQueryNarrowedSinceOpened(filters, { filters: { status: "done" } }, opened)).toBe(true);
    expect(isTableQueryNarrowedSinceOpened(filters, { filters: { status: "open", name: "x" } }, opened)).toBe(true);
  });
});

describe("a date filter", () => {
  it("is read like a text filter with one key and a placeholder", () => {
    const read = parsePhiTableWidgetConfig({ features: { filters: [{ key: "on", type: "date", label: "On", placeholder: "Pick", defaultValue: "2026-01-01" }] } });
    expect(read.features.filters).toMatchObject([{ key: "on", type: "date", label: "On", placeholder: "Pick", defaultValue: "2026-01-01" }]);
  });

  it("is refused with a placeholder of the wrong type", () => {
    expect(() => parsePhiTableWidgetConfig({ features: { filters: [{ key: "on", type: "date", label: "On", placeholder: 3 }] } })).toThrow();
  });
});
