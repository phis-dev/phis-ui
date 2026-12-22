import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS, PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER } from "../../../../../constants/core-data-provider-keys";
import { applyPhiValueLabels } from "../../../../../components/widgets/client/shared/phi-value-labels";
import { readPhiInstalledAddonsOptions } from "../../services/installed-addons-options";
import { renderTableValue } from "./client";
import { parsePhiTableWidgetConfig } from "./config";
import { PHI_RECORD_WIDGET_DEFINITION } from "../record/config";

/* What a stored value is called, from one Options Provider (TABLES.md, "Value labels from a Provider"). */

const provider = PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER;
const parse = (columns: unknown[]) => parsePhiTableWidgetConfig({ presentation: { columns } });

describe("valueLabelsProvider", () => {
  it("is read on a column and on a Record field", () => {
    const column = parse([{ key: "a", title: "A", fieldKey: "a", valueLabelsProvider: provider }]).presentation.columns[0]!;
    expect(column.valueLabelsProvider).toMatchObject({ providerKey: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.installedAddons });
    const record = PHI_RECORD_WIDGET_DEFINITION.parseConfig({ presentation: { fields: [{ key: "a", fieldKey: "a", valueLabelsProvider: provider }] } });
    expect(record.presentation.fields[0]!.valueLabelsProvider).toMatchObject({ providerKey: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.installedAddons });
  });

  it("is refused where one Table names two Providers, as it asks one", () => {
    expect(() => parse([
      { key: "a", title: "A", fieldKey: "a", valueLabelsProvider: provider },
      { key: "b", title: "B", fieldKey: "b", valueLabelsProvider: { providerKey: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.siteLocales } },
    ])).toThrow();
  });

  it("maps an Add-on id to its name, keeps the placement's own words first, and leaves the unknown raw", () => {
    const labels = { "@acme/crm": "Acme CRM", cli: "x" };
    const mapped = applyPhiValueLabels({ renderer: "tags" as const, valueMap: { cli: "CLI" } }, labels);
    expect(mapped.valueMap).toEqual({ "@acme/crm": "Acme CRM", cli: "CLI" });
    expect((mapped.valueMap as Record<string, string> | undefined)?.["@acme/unknown"]).toBeUndefined();
    const untouched = { renderer: "text" as const };
    expect(applyPhiValueLabels(untouched, undefined)).toBe(untouched);
  });
});

describe("the installed Add-ons Options Provider", () => {
  it("answers the id as value and the manifest name as label", () => {
    expect(readPhiInstalledAddonsOptions({ addons: [{ id: "@acme/crm", name: " Acme CRM " }, { id: "@acme/x", name: "" }, { name: "no id" }, 3] }))
      .toEqual([{ value: "@acme/crm", label: "Acme CRM" }, { value: "@acme/x", label: "@acme/x" }]);
    expect(readPhiInstalledAddonsOptions(null)).toEqual([]);
  });
});

/* The three id text filters are selects over the provider, and the id columns name through it. */
describe("the Add-on id surfaces", () => {
  const read = (path: string) => readFileSync(join(__dirname, "../../..", path), "utf8");
  it.each([
    ["user-management/trees/phi-default-admin-users-access-page-tree.ts", /key: "addonId", type: "select"[^}]*PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER/u],
    ["taxes/trees/journal-page-tree.ts", /key: "addon", type: "select"[^}]*PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER/u],
    ["billing/trees/accounting-documents-page-tree.ts", /key: "source", type: "select"[^}]*PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER/u],
    ["cdn/trees/phi-default-admin-cdn-page-tree.ts", /key: "origin"[^}]*valueLabelsProvider/u],
    ["taxes/trees/sources-page-tree.ts", /key: "providerAddonId"[^}]*valueLabelsProvider/u],
    ["billing/trees/accounting-series-page-tree.ts", /key: "sources"[^}]*valueLabelsProvider/u],
    ["intra/trees/phi-default-intra-customer-file-page-tree.ts", /key: "source"[^}]*valueLabelsProvider/u],
  ])("%s", (path, pattern) => {
    expect(read(path)).toMatch(pattern);
  });
});

describe("a column that declares no valueLabelsProvider", () => {
  it("shows its own value, not the Provider's name for it", () => {
    const labels = { shop: "Shop Add-on" };
    const cell = (column: object) => renderTableValue("shop", column as never, {}, {} as never, labels);
    expect(JSON.stringify(cell({ key: "tag", fieldKey: "tag", renderer: "text" }))).not.toContain("Shop Add-on");
    expect(JSON.stringify(cell({ key: "addon", fieldKey: "addon", renderer: "text", valueLabelsProvider: provider })))
      .toContain("Shop Add-on");
  });
});
