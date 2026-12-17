import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { PhiIntlLocaleProvider } from "../../../../../components/root/phi-intl-locale";
import { isPhiConfigError } from "../../../../../components/widgets/config/strict-config-reader";
import type { PhiTableFilterDefinition } from "../../../../../types/table-widget";
import { TableFilter } from "./client";
import { parsePhiTableWidgetConfig } from "./config";

vi.mock("../../../../../components/root/phi-config-provider", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePhiConfig: () => ({ token: { paddingXS: 8, paddingXXS: 4, colorBorder: "#ccc", borderRadiusSM: 4 } }),
}));

/*
 * How wide a filter's Control is (TABLES.md, "Filter width"; owner, 2026-12-09): a select as wide as its
 * widest option unless the filter says otherwise, and a filter's `sizing` read as a column's, without
 * `fill`.
 */
function readFilters(filters: Record<string, unknown>[]) {
  return parsePhiTableWidgetConfig({ features: { filters } }).features.filters ?? [];
}

function expectConfigError(filters: Record<string, unknown>[], path: string) {
  let caught: unknown;
  try {
    readFilters(filters);
  } catch (error) {
    caught = error;
  }
  expect(isPhiConfigError(caught) ? caught.path : caught).toBe(path);
}

describe("a filter's sizing in the config", () => {
  it("is read as a column's: a fixed width, or bounds around the Control's own", () => {
    const [fixed, bounded, plain] = readFilters([
      { key: "state", label: "State", type: "select", options: [{ value: "a", label: "A" }], sizing: { mode: "fixed", width: "12rem" } },
      { key: "name", label: "Name", type: "text", sizing: { minWidth: 160, maxWidth: "20rem" } },
      { key: "active", label: "Active", type: "boolean" },
    ]);
    expect(fixed).toMatchObject({ sizing: { mode: "fixed", width: "12rem" } });
    expect(bounded).toMatchObject({ sizing: { mode: "content", minWidth: 160, maxWidth: "20rem" } });
    expect(plain).not.toHaveProperty("sizing");
  });

  it("refuses what it cannot carry: fill, a fixed width without one, a length that is none", () => {
    expectConfigError([{ key: "f", label: "F", type: "select", sizing: { mode: "fill" } }], "features.filters[0].sizing.mode");
    expectConfigError([{ key: "f", label: "F", type: "text", sizing: { mode: "fixed" } }], "features.filters[0].sizing.width");
    expectConfigError([{ key: "f", label: "F", type: "text", sizing: { minWidth: "wide" } }], "features.filters[0].sizing.minWidth");
    expectConfigError([{ key: "f", label: "F", type: "text", sizing: "wide" }], "features.filters[0].sizing");
  });

  it("refuses a width for a date picker and a switch, and lets the default stand there", () => {
    expectConfigError([{ key: "d", label: "D", type: "date", sizing: { mode: "fixed", width: 200 } }], "features.filters[0].sizing");
    expectConfigError([{ key: "r", label: "R", type: "dateRange", startKey: "from", endKey: "to", sizing: { maxWidth: 300 } }], "features.filters[0].sizing");
    expectConfigError([{ key: "b", label: "B", type: "boolean", control: "switch", sizing: { mode: "fixed", width: 80 } }], "features.filters[0].sizing");
    const [date] = readFilters([{ key: "d", label: "D", type: "date", sizing: { mode: "content" } }]);
    expect(date).not.toHaveProperty("sizing");
  });
});

function render(filter: PhiTableFilterDefinition) {
  return renderToStaticMarkup(
    <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>
      {createElement(TableFilter, { filter, value: undefined, size: "small", onChange: () => {} })}
    </PhiIntlLocaleProvider>,
  );
}

describe("a filter's Control", () => {
  const options = [{ value: "draft", label: "Draft" }, { value: "published", label: "Published" }];

  it("is as wide as its widest option where no width is configured", () => {
    expect(render({ key: "state", label: "State", type: "select", options }))
      .toContain("width:min(max(calc(8.5ch + 18px + 1.25em), 144px), 233px)");
    // A single select filter stops at the search box's 233 (owner, 2026-12-17).
    expect(render({ key: "state", label: "State", type: "select", options })).toContain("max-width:233px");
    // A multiple select is never fitted to its options (owner, 2026-12-09); as a filter it starts at the
    // search box's 233 and grows with its tags up to 610 (owner, 2026-12-17).
    const multiple = render({ key: "state", label: "State", type: "select", multiple: true, options });
    expect(multiple).toContain("min-width:min(233px, 100cqw)");
    expect(multiple).toContain("max-width:610px");
    expect(multiple).not.toContain("8.5ch");
  });

  it("takes a configured fixed width instead", () => {
    const markup = render({ key: "state", label: "State", type: "select", options, sizing: { mode: "fixed", width: "12rem" } });
    expect(markup).toContain("width:12rem");
    expect(markup).not.toContain("ch +");
  });

  it("is held in configured bounds around its own width", () => {
    expect(render({ key: "active", label: "Active", type: "boolean", sizing: { mode: "content", minWidth: 160, maxWidth: 240 } }))
      .toMatch(/width:min\(max\(calc\([^;"]+\), 144px\), 233px\);min-width:160px;max-width:240px/u);
    expect(render({ key: "name", label: "Name", type: "text", sizing: { mode: "fixed", width: 300 } }))
      .toContain("width:300px");
  });
});
