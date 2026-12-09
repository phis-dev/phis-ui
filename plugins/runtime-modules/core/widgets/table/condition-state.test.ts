import { describe, expect, it } from "vitest";

import { evaluatePhiRuntimeConditionExpression, type PhiRuntimeConditionExpression } from "../../../../../types/runtime-condition";
import { checkPhiPresetTables } from "../../../../../helpers/preset-table-check";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import type { PhiResolvedCmsPageTree } from "../../../../../types/cms";
import { createPhiPresetCmsInstanceIdMap } from "../../../../../types/cms-instance-id";
import { createPhiSignalAddress, type PhiSignalAddress } from "../../../../../types/signals";
import {
  listPhiTableConditionFilterKeys,
  pickPhiTableConditionFilterValues,
  resolvePhiTableConditionWidgets,
} from "./condition-state";
import { parsePhiTableWidgetConfig } from "./config";

/* A Table's conditions on its own state (TABLES.md, "The Table's own state"). */

const IDS = createPhiPresetCmsInstanceIdMap({
  domain: "page",
  ownerModuleId: "@phis/ui/modules/table-condition-state-test",
  presetKey: "table-condition-state-test",
}, ["table", "other"]);
const TABLE_ID = IDS.table;
const ADDRESS = createPhiSignalAddress("cms", TABLE_ID);
const OTHER = createPhiSignalAddress("cms", IDS.other);
const empty = {
  source: "widget",
  widgetAddress: ADDRESS,
  valuePath: "totalRows",
  operator: "falsy",
  reason: "Nothing to check.",
} as const satisfies PhiRuntimeConditionExpression;

const judge = (expression: PhiRuntimeConditionExpression, total: number | null, sender: PhiSignalAddress | null = ADDRESS) =>
  evaluatePhiRuntimeConditionExpression(expression, {
    widgets: resolvePhiTableConditionWidgets(sender, total),
  });

describe("a condition on the Table's own row count", () => {
  it("holds while the Table counts no rows and not once it counts one", () => {
    expect(judge(empty, 0)).toBe("matched");
    expect(judge(empty, 3)).toBe("not-matched");
    expect(judge({ ...empty, operator: "truthy" }, 3)).toBe("matched");
  });

  it("is unavailable until the Table has counted, and answers its whenUnavailable meanwhile", () => {
    expect(judge(empty, null)).toBe("unavailable");
    expect(judge({ ...empty, whenUnavailable: "not-matched" }, null)).toBe("not-matched");
    expect(judge({ ...empty, whenUnavailable: "not-matched" }, 0)).toBe("matched");
  });

  it("is not answered for another Widget's address, nor by a Table without one", () => {
    expect(judge({ ...empty, widgetAddress: OTHER }, 0)).toBe("unavailable");
    expect(judge(empty, 0, null)).toBe("unavailable");
  });
});

const parseToolbar = (disabledWhen: unknown) => parsePhiTableWidgetConfig({
  presentation: { columns: [{ key: "title", title: "Title", fieldKey: "title" }] },
  features: { actions: { toolbar: [{ key: "sync", label: "Check now", execution: "provider", disabledWhen }] } },
});

describe("reading a Table's own-state condition", () => {
  it("takes a widget condition on totalRows, with its whenUnavailable and reason", () => {
    const condition = { ...empty, whenUnavailable: "not-matched" };
    expect(parseToolbar(condition).features.actions?.toolbar?.[0]?.disabledWhen).toEqual(condition);
    expect(parseToolbar({ match: "any", conditions: [condition] }).features.actions?.toolbar?.[0]?.disabledWhen)
      .toEqual({ match: "any", conditions: [condition] });
  });

  it("refuses a field the Table does not report, and an address that is no CMS Widget's", () => {
    expect(() => parseToolbar({ ...empty, valuePath: "pageRows" })).toThrow(/disabledWhen.*totalRows/u);
    expect(() => parseToolbar({ match: "all", conditions: [{ ...empty, valuePath: "rows" }] })).toThrow(/disabledWhen/u);
    expect(() => parseToolbar({ ...empty, widgetAddress: "region:content" })).toThrow(/disabledWhen.*cms:<id>/u);
  });

  it("refuses it on another Widget of the tree, where only the Table itself answers", () => {
    const tree = (widgetAddress: PhiSignalAddress) => ({
      contentWidgets: [{
        id: TABLE_ID,
        widgetType: PhiCmsWidgetType.Table,
        config: {
          // A placement condition on a neighbour is the page's to judge, not the Table's.
          visibleWhen: { ...empty, widgetAddress: OTHER },
          features: { actions: { toolbar: [{ key: "sync", disabledWhen: { ...empty, widgetAddress } }] } },
        },
      }],
    }) as unknown as PhiResolvedCmsPageTree;
    expect(checkPhiPresetTables(tree(ADDRESS), { dataProviders: [] })).toEqual([]);
    expect(checkPhiPresetTables(tree(OTHER), { dataProviders: [] }).map((finding) => finding.message))
      .toEqual([expect.stringContaining(`"${OTHER}"`)]);
  });
});

describe("a condition on the Table's own filters", () => {
  const customers = {
    source: "widget",
    widgetAddress: ADDRESS,
    valuePath: "filters.accountType",
    operator: "notEquals",
    value: "customer",
    whenUnavailable: "matched",
  } as const satisfies PhiRuntimeConditionExpression;
  const withFilters = (filters: Record<string, unknown>) => evaluatePhiRuntimeConditionExpression(customers, {
    widgets: resolvePhiTableConditionWidgets(ADDRESS, null, filters),
  });

  it("reads the value a filter holds now, before the Table has counted", () => {
    expect(withFilters({ accountType: "staff" })).toBe("matched");
    expect(withFilters({ accountType: "customer" })).toBe("not-matched");
  });

  it("answers whenUnavailable for a filter that holds nothing", () => {
    expect(withFilters({})).toBe("matched");
    expect(evaluatePhiRuntimeConditionExpression({ ...customers, whenUnavailable: undefined }, {
      widgets: resolvePhiTableConditionWidgets(ADDRESS, 4, {}),
    })).toBe("unavailable");
  });

  it("keeps only the Table's own filter keys, a date range by its two keys, and leaves empty values out", () => {
    const keys = listPhiTableConditionFilterKeys([
      { key: "accountType", type: "select" },
      { key: "period", type: "dateRange", startKey: "from", endKey: "to" },
    ]);
    expect(keys).toEqual(["accountType", "period", "from", "to"]);
    expect(pickPhiTableConditionFilterValues({ accountType: "staff", from: "2026-01-01", to: "", pinned: "x" }, keys))
      .toEqual({ accountType: "staff", from: "2026-01-01" });
  });
});

const parseColumns = (visibleWhen: unknown, filters: unknown[] = [{ key: "accountType", type: "select", label: "Account" }]) =>
  parsePhiTableWidgetConfig({
    presentation: { columns: [{ key: "title", title: "Title", fieldKey: "title", visibleWhen }] },
    features: { filters },
  });

describe("reading a column's visibleWhen", () => {
  const onFilter = { source: "widget", widgetAddress: ADDRESS, valuePath: "filters.accountType", operator: "notEquals", value: "customer" };

  it("takes a condition on the Table's own state, its filters among it", () => {
    expect(parseColumns(onFilter).presentation.columns[0]?.visibleWhen).toEqual(onFilter);
    expect(parseColumns({ ...empty, operator: "truthy" }).presentation.columns[0]?.visibleWhen).toMatchObject({ valuePath: "totalRows" });
  });

  it("refuses a filter the Table does not have, wherever the condition stands", () => {
    expect(() => parseColumns(onFilter, [])).toThrow(/presentation\.columns\[0\]\.visibleWhen.*filters\.accountType/u);
    expect(() => parseColumns({ ...onFilter, valuePath: "filters.enabled" })).toThrow(/filters\.enabled/u);
    expect(() => parseToolbar({ ...onFilter, valuePath: "filters.accountType" })).toThrow(/features\.actions\.toolbar\[0\]\.disabledWhen/u);
    expect(() => parseColumns({ ...onFilter, valuePath: "filters." })).toThrow(/filters\.<filter key>/u);
  });

  it("refuses a row condition: a column is one for every row", () => {
    expect(() => parseColumns({ source: "row", valuePath: "visible", operator: "truthy" })).toThrow(/visibleWhen.*a column has no row/u);
  });
});

describe("a binding field's disabledWhen", () => {
  const parseBinding = (disabledWhen: unknown) => parsePhiTableWidgetConfig({
    presentation: { columns: [{ key: "title", title: "Title", fieldKey: "title" }] },
    features: { tools: { bindingFields: [{ key: "scopeKey", label: "Scope", disabledWhen }] } },
  }).features.tools?.bindingFields?.[0]?.disabledWhen;

  it("takes one value or a list of values", () => {
    expect(parseBinding({ fieldKey: "kind", equals: "area" })).toEqual({ fieldKey: "kind", equals: "area" });
    expect(parseBinding({ fieldKey: "kind", equals: false })).toEqual({ fieldKey: "kind", equals: false });
    expect(parseBinding({ fieldKey: "kind", in: ["area", "modules"] })).toEqual({ fieldKey: "kind", in: ["area", "modules"] });
  });

  it("refuses both, neither, an empty list and a wrong type", () => {
    expect(() => parseBinding({ fieldKey: "kind", equals: "area", in: ["area"] })).toThrow(/disabledWhen/u);
    expect(() => parseBinding({ fieldKey: "kind" })).toThrow(/disabledWhen/u);
    expect(() => parseBinding({ fieldKey: "kind", in: [] })).toThrow(/disabledWhen\.in/u);
    expect(() => parseBinding({ fieldKey: "kind", in: "area" })).toThrow(/disabledWhen\.in/u);
    expect(() => parseBinding({ fieldKey: "kind", in: ["area", 1] })).toThrow(/disabledWhen\.in/u);
    expect(() => parseBinding({ fieldKey: "kind", equals: ["area"] })).toThrow(/disabledWhen\.equals/u);
  });
});
