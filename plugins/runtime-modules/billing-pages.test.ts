import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { createPhiAppRuntimeModuleCatalog } from "./area-catalogs/app";
import { createPhiAccountingRuntimeModuleCatalog } from "./area-catalogs/accounting";
import {
  compilePhiCmsActiveRouteTable,
  resolvePhiCmsActiveNavigationSurfaces,
  resolvePhiCmsDescriptorCatalog,
  resolvePhiCmsRoutePreset,
} from "./descriptor-compiler";
import { PHI_BILLING_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./billing/data-providers";
import { PHI_BILLING_RUNTIME_MODULE_DEFINITION } from "./billing/definition";
import { PHI_BILLING_FORM_IDS, PHI_BILLING_PAGE_PRESET_KEYS, PHI_BILLING_RUNTIME_MODULE_ID } from "./billing/ids";
import { PHI_TAXES_RUNTIME_MODULE_ID } from "./taxes/ids";
import { PHI_BILLING_RUNTIME_MODULE_ROUTES } from "./billing/presets";
import { PHI_BILLING_RUNTIME_MODULE_FORMS } from "./billing/forms";
import { createPhiDefaultAreaRuntimeModuleIds } from "./area-module-defaults";
import { checkPhiPresetTreeContract } from "../../helpers/preset-tree-contract-check";
import { checkPhiPresetTables } from "../../helpers/preset-table-check";
import { checkPhiPresetForms } from "../../helpers/preset-form-check";
import { checkPhiPresetTextSources } from "../../helpers/preset-text-source-check";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PhiCmsWidgetType } from "../../constants/cms-widget-types";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import type { PhiCmsPageNode } from "../../types/cms";
import { PHI_CORE_SERVER_BINDING } from "../../types/server-capabilities";

const page = (path: string, areaMask: number) => ({
  id: 43,
  siteId: 1,
  areaMask,
  path,
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: areaMask,
  accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null,
  descriptionMsgId: null,
  heroRootLayoutNodeId: null,
  headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null,
  footerTopRootLayoutNodeId: null,
  drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null,
  layoutConfig: {},
}) satisfies PhiCmsPageNode;

const ACCOUNTING_LADDER = `${PHI_CORE_ROLE_PROVIDER_ID}:accounting` as const;
const viewer = (flags: number, accountingLevel = 0) => ({
  access: "authenticated" as const,
  roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags }],
  groupClaims: [],
  levelClaims: accountingLevel ? [{ ladder: ACCOUNTING_LADDER, level: accountingLevel, duties: 0 }] : [],
});

const PAGES = {
  [PHI_BILLING_PAGE_PRESET_KEYS.appDocuments]: page("/billing", 2),
  [PHI_BILLING_PAGE_PRESET_KEYS.accountingDocuments]: page("/billing", 16),
  [PHI_BILLING_PAGE_PRESET_KEYS.accountingSeries]: page("/settings/number-series", 16),
  [PHI_BILLING_PAGE_PRESET_KEYS.accountingDunning]: page("/dunning", 16),
  [PHI_BILLING_PAGE_PRESET_KEYS.accountingToPrint]: page("/to-print", 16),
  [PHI_BILLING_PAGE_PRESET_KEYS.accountingSettings]: page("/settings/billing", 16),
} as const;

async function loadTree(presetKey: keyof typeof PAGES, roleFlags: number = PhiBaseRole.Accountant, accountingLevel = 0) {
  const route = PHI_BILLING_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === presetKey);
  return route!.loadTree({ page: PAGES[presetKey], runtime: { locale: { current: "en" }, viewer: viewer(roleFlags, accountingLevel) } } as never);
}

function routeIn(area: "app" | "accounting", path: string) {
  const entries = area === "app" ? createPhiAppRuntimeModuleCatalog() : createPhiAccountingRuntimeModuleCatalog();
  const table = compilePhiCmsActiveRouteTable({
    catalog: resolvePhiCmsDescriptorCatalog(entries),
    area,
    activeModuleIds: new Set<PhiRuntimeModuleId>([...entries.keys()]),
  });
  return resolvePhiCmsRoutePreset(table, path);
}

/** The Core module "Billing" (phis-server `billing:v1`; owner, 2026-11-27). */
describe("the Billing Module", () => {
  it("is a Core module of the App and Accounting Areas, off until a Site switches it on", () => {
    expect(PHI_BILLING_RUNTIME_MODULE_DEFINITION.eligibleAreas).toEqual(["app", "accounting"]);
    expect(PHI_BILLING_RUNTIME_MODULE_DEFINITION.serverBinding).toBe(PHI_CORE_SERVER_BINDING);
    expect(createPhiDefaultAreaRuntimeModuleIds("app")).not.toContain(PHI_BILLING_RUNTIME_MODULE_ID);
    expect(createPhiDefaultAreaRuntimeModuleIds("accounting")).not.toContain(PHI_BILLING_RUNTIME_MODULE_ID);
    expect(routeIn("app", "/phis/ui/billing")?.descriptor.presetKey).toBe(PHI_BILLING_PAGE_PRESET_KEYS.appDocuments);
    expect(routeIn("accounting", "/phis/ui/billing")?.descriptor.presetKey).toBe(PHI_BILLING_PAGE_PRESET_KEYS.accountingDocuments);
    expect(routeIn("accounting", "/phis/ui/settings/number-series")?.descriptor.presetKey).toBe(PHI_BILLING_PAGE_PRESET_KEYS.accountingSeries);
    expect(routeIn("accounting", "/phis/ui/dunning")?.descriptor.presetKey).toBe(PHI_BILLING_PAGE_PRESET_KEYS.accountingDunning);
    expect(routeIn("accounting", "/phis/ui/to-print")?.descriptor.presetKey).toBe(PHI_BILLING_PAGE_PRESET_KEYS.accountingToPrint);
    expect(routeIn("accounting", "/phis/ui/settings/billing")?.descriptor.presetKey).toBe(PHI_BILLING_PAGE_PRESET_KEYS.accountingSettings);
  });

  it("offers the daily Accounting entries to Admin and Accountant, the Settings to a Manager of Accounting, and the App's to every member", () => {
    const staff = { access: "roles", providerId: PHI_CORE_ROLE_PROVIDER_ID, allowedRoleFlags: PhiBaseRole.Accountant };
    const manager = { access: "levels", ladder: ACCOUNTING_LADDER, minLevel: 15 };
    expect(PHI_BILLING_RUNTIME_MODULE_ROUTES.map((route) => [
      route.presetKey,
      route.navigation?.[0]?.anchor,
      route.navigation?.[0]?.item.accessPolicy ?? null,
    ])).toEqual([
      [PHI_BILLING_PAGE_PRESET_KEYS.appDocuments, "main", null],
      [PHI_BILLING_PAGE_PRESET_KEYS.accountingDocuments, "main", staff],
      [PHI_BILLING_PAGE_PRESET_KEYS.accountingDunning, "main", staff],
      [PHI_BILLING_PAGE_PRESET_KEYS.accountingToPrint, "main", staff],
      [PHI_BILLING_PAGE_PRESET_KEYS.accountingSeries, "settings", manager],
      [PHI_BILLING_PAGE_PRESET_KEYS.accountingSettings, "settings", manager],
    ]);
  });

  it("leaves Accounting's Settings container out while no Module hangs a page under it", () => {
    const entries = createPhiAccountingRuntimeModuleCatalog();
    const catalog = resolvePhiCmsDescriptorCatalog(entries);
    // The Taxes Module hangs its Settings page there too, so it is left out with Billing.
    const sidebar = (withBilling: boolean) => {
      const activeModuleIds = new Set<PhiRuntimeModuleId>(
        [...entries.keys()].filter((moduleId) => moduleId !== PHI_TAXES_RUNTIME_MODULE_ID &&
          (withBilling || moduleId !== PHI_BILLING_RUNTIME_MODULE_ID)),
      );
      const surface = resolvePhiCmsActiveNavigationSurfaces({
        catalog,
        area: "accounting",
        activeModuleIds,
        routeTable: compilePhiCmsActiveRouteTable({ catalog, area: "accounting", activeModuleIds }),
      }).find(({ navKey }) => navKey === "accounting:sidebar")!;
      return surface.items.map((item) => [item.label.defaultMessage, item.children.map((child) => child.label.defaultMessage)]);
    };
    expect(sidebar(true)).toContainEqual(["Settings", ["Number series", "Billing"]]);
    expect(sidebar(false).map(([label]) => label)).not.toContain("Settings");
  });

  it.each(Object.keys(PAGES) as (keyof typeof PAGES)[])("builds %s to the preset contracts, its Tables to the Provider's resources", async (presetKey) => {
    const tree = await loadTree(presetKey, PhiBaseRole.Admin);
    expect(checkPhiPresetTreeContract(tree, { page: PAGES[presetKey], forms: PHI_BILLING_RUNTIME_MODULE_FORMS })).toEqual([]);
    expect(checkPhiPresetTables(tree, { dataProviders: PHI_BILLING_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
    expect(checkPhiPresetTextSources(tree)).toEqual([]);
  });

  it("says to a Maintainer that the Accounting pages are Admin's and Accountant's, and reads nothing for them", async () => {
    for (const presetKey of [
      PHI_BILLING_PAGE_PRESET_KEYS.accountingDocuments,
      PHI_BILLING_PAGE_PRESET_KEYS.accountingSeries,
      PHI_BILLING_PAGE_PRESET_KEYS.accountingDunning,
      PHI_BILLING_PAGE_PRESET_KEYS.accountingToPrint,
      PHI_BILLING_PAGE_PRESET_KEYS.accountingSettings,
    ] as const) {
      const tree = await loadTree(presetKey, PhiBaseRole.Maintainer);
      expect(tree.contentWidgets.map((widget) => widget.widgetType)).toEqual([PhiCmsWidgetType.SimpleText]);
      expect(tree.overlays).toEqual([]);
    }
  });

  it("opens a document's details, opens and downloads it, retries a failed fetch, and records a payment or writes off, in Accounting", async () => {
    const tree = await loadTree(PHI_BILLING_PAGE_PRESET_KEYS.accountingDocuments);
    const table = tree.contentWidgets.find((widget) => widget.widgetType === PhiCmsWidgetType.Table)!;
    const config = table.config as {
      features: { actions: { row: { key: string; confirm?: unknown; visibleWhen?: unknown }[] }; filters: { key: string }[] };
    };
    expect(config.features.actions.row.map((action) => action.key))
      .toEqual(["view", "open", "download", "retry", "settle", "writeOff", "markSent", "deliverByEmail", "deliverOnPaper"]);
    // Each delivery act asks first and shows only where the row says it applies.
    expect(config.features.actions.row.filter((action) => ["markSent", "deliverByEmail", "deliverOnPaper"].includes(action.key))
      .map((action) => [action.visibleWhen, Boolean(action.confirm)])).toEqual([
      [{ source: "row", valuePath: "printPending", operator: "truthy" }, true],
      [{ source: "row", valuePath: "toEmail", operator: "truthy" }, true],
      [{ source: "row", valuePath: "toPaper", operator: "truthy" }, true],
    ]);
    expect(config.features.actions.row.find((action) => action.key === "retry")?.confirm).toBeDefined();
    for (const key of ["settle", "writeOff"]) {
      expect(config.features.actions.row.find((action) => action.key === key)?.visibleWhen)
        .toEqual({ source: "row", valuePath: "settleable", operator: "truthy" });
    }
    expect(config.features.filters.map((filter) => filter.key))
      .toEqual(["userId", "issuerKind", "issuer", "kinds", "source", "period", "status", "paymentState"]);
    expect(tree.overlays.map((overlay) => (overlay.config as { openActionKey?: string }).openActionKey)).toEqual(["view", "settle", "writeOff"]);
    // Each Form opens on the document's settlement record, named in the dialog's title.
    const forms = tree.contentWidgets.filter((widget) => widget.widgetType === PhiCmsWidgetType.Form)
      .map((widget) => widget.config as { formId: string; source: { resourceKey: string }; openActionKey: string });
    expect(forms.map((form) => [form.formId, form.source.resourceKey, form.openActionKey])).toEqual([
      [PHI_BILLING_FORM_IDS.settlementRecord, "settlement", "settle"],
      [PHI_BILLING_FORM_IDS.writeOff, "settlement", "writeOff"],
    ]);
  });

  it("shows the person's own documents with what is open and due, and leads to paying online where Core answers a payPath", async () => {
    const tree = await loadTree(PHI_BILLING_PAGE_PRESET_KEYS.appDocuments);
    const table = tree.contentWidgets.find((widget) => widget.widgetType === PhiCmsWidgetType.Table)!;
    const config = table.config as {
      presentation: { columns: { key: string; fieldKey: string; secondary?: { fieldKey: string } }[] };
      features: { actions: { row: Record<string, unknown>[] } };
    };
    expect(config.presentation.columns.find((column) => column.key === "paymentState"))
      .toMatchObject({ fieldKey: "paymentStatus", secondary: { fieldKey: "openLabel" } });
    expect(config.presentation.columns.map((column) => column.key)).toEqual(expect.arrayContaining(["dueAt", "credited"]));
    expect(config.features.actions.row.find((action) => action.key === "pay")).toMatchObject({
      execution: "link",
      hrefPath: "payPath",
      newTab: true,
      visibleWhen: { source: "row", valuePath: "payPath", operator: "truthy" },
    });
    // How to pay a document with something open: a dialog whose record reads the person's own document.
    expect(config.features.actions.row.find((action) => action.key === "details")).toMatchObject({
      execution: "signal",
      visibleWhen: { source: "row", valuePath: "openAmount", operator: "truthy" },
    });
    expect(tree.overlays.map((overlay) => (overlay.config as { openActionKey?: string }).openActionKey)).toEqual(["details"]);
    const record = tree.contentWidgets.find((widget) => widget.widgetType === PhiCmsWidgetType.Record)!;
    expect(record.config).toMatchObject({ source: { resourceKey: "own" }, openActionKey: "details" });
    expect((record.config.presentation as { fields: { fieldKey: string }[] }).fields.map((field) => field.fieldKey))
      .toEqual(expect.arrayContaining(["dueAt", "iban", "bic", "paymentReference", "paymentCode", "lines", "net", "taxLines", "total"]));
  });

  it("says in Accounting what a payment and a write-off did, with values of Core's answer", async () => {
    const tree = await loadTree(PHI_BILLING_PAGE_PRESET_KEYS.accountingDocuments);
    const feedback = tree.contentWidgets.filter((widget) => widget.widgetType === PhiCmsWidgetType.Form)
      .map((widget) => (widget.config as { feedback: { successText: { params: string[] } } }).feedback.successText.params);
    expect(feedback).toEqual([["periodRefusal.error"], ["document.number"]]);
  });

  it("tells an Accountant below Manager of Accounting that the settings and the number series are not theirs, and reads nothing", async () => {
    for (const presetKey of [PHI_BILLING_PAGE_PRESET_KEYS.accountingSeries, PHI_BILLING_PAGE_PRESET_KEYS.accountingSettings] as const) {
      for (const level of [0, 7]) {
        const tree = await loadTree(presetKey, PhiBaseRole.Accountant, level);
        expect(tree.contentWidgets.map((widget) => widget.widgetType)).toEqual([PhiCmsWidgetType.SimpleText]);
        expect(tree.overlays).toEqual([]);
      }
    }
  });

  it("lets a Manager of Accounting who is an Accountant edit the settings and the number series as the Admin does", async () => {
    const series = await loadTree(PHI_BILLING_PAGE_PRESET_KEYS.accountingSeries, PhiBaseRole.Accountant, 15);
    expect(series.overlays.map((overlay) => (overlay.config as { openActionKey?: string }).openActionKey)).toEqual(["create", "createCustomer", "edit", "replace"]);
    const settings = await loadTree(PHI_BILLING_PAGE_PRESET_KEYS.accountingSettings, PhiBaseRole.Accountant, 15);
    const modes = settings.contentWidgets.filter((entry) => entry.widgetType === PhiCmsWidgetType.Table)
      .map((widget) => (widget.config as { features: { editing?: { mode: string } } }).features.editing?.mode);
    expect(modes.slice(0, 3)).toEqual(["cell", "cell", "cell"]);
  });

  it("adds, changes and replaces a series in dialogs of its Forms, and closes one after asking", async () => {
    const tree = await loadTree(PHI_BILLING_PAGE_PRESET_KEYS.accountingSeries, PhiBaseRole.Admin);
    expect(tree.overlays.map((overlay) => (overlay.config as { openActionKey?: string }).openActionKey)).toEqual(["create", "createCustomer", "edit", "replace"]);
    const forms = tree.contentWidgets.filter((widget) => widget.widgetType === PhiCmsWidgetType.Form)
      .map((widget) => (widget.config as { formId: string }).formId);
    expect(forms).toEqual([
      PHI_BILLING_FORM_IDS.seriesCreate, PHI_BILLING_FORM_IDS.seriesCustomerCreate, PHI_BILLING_FORM_IDS.seriesEdit, PHI_BILLING_FORM_IDS.seriesReplace,
    ]);
    // The customer numbers are added in a dialog of their own, under the key `customer`, with the next number previewed.
    const customer = PHI_BILLING_RUNTIME_MODULE_FORMS.find((form) => form.formId === PHI_BILLING_FORM_IDS.seriesCustomerCreate)!;
    expect(customer.descriptor.fields.map((field) => [field.key, field.initialValue])).toEqual([
      ["key", "customer"], ["label", "Customer numbers"], ["template", undefined], ["reset", "yearly"], ["next", undefined],
    ]);
    const table = tree.contentWidgets.find((widget) => widget.widgetType === PhiCmsWidgetType.Table)!;
    const config = table.config as { features: { actions: { toolbar: { key: string }[] } }; presentation: { columns: { key: string; fieldKey: string }[] } };
    expect(config.features.actions.toolbar.map((action) => action.key)).toEqual(["create", "createCustomer"]);
    expect(config.presentation.columns.find((column) => column.key === "kinds")!.fieldKey).toBe("numbers");
    expect(checkPhiPresetForms(PHI_BILLING_RUNTIME_MODULE_FORMS)).toEqual([]);
  });

  it("lists the documents to print, opens each one, and marks it as sent or sends it by email instead", async () => {
    const tree = await loadTree(PHI_BILLING_PAGE_PRESET_KEYS.accountingToPrint);
    const table = tree.contentWidgets.find((widget) => widget.widgetType === PhiCmsWidgetType.Table)!;
    const config = table.config as { source: { resourceKey: string }; features: { actions: { row: { key: string; execution: string }[] } } };
    expect(config.source.resourceKey).toBe("to-print");
    expect(config.features.actions.row.map((action) => [action.key, action.execution])).toEqual([
      ["open", "provider"], ["download", "provider"], ["markSent", "provider"], ["deliverByEmail", "provider"], ["deliverOnPaper", "provider"],
    ]);
  });

  it("lists the invoices in dunning, switches to those whose dunning ended, and offers what Accounting can already do with them", async () => {
    const tree = await loadTree(PHI_BILLING_PAGE_PRESET_KEYS.accountingDunning);
    expect(tree.contentWidgets.map((widget) => widget.widgetType).slice(0, 2)).toEqual([PhiCmsWidgetType.SimpleText, PhiCmsWidgetType.Table]);
    const table = tree.contentWidgets.find((widget) => widget.widgetType === PhiCmsWidgetType.Table)!;
    const config = table.config as {
      source: { resourceKey: string; params: Record<string, unknown> };
      presentation: { columns: { key: string }[] };
      features: { filters: { key: string; type: string; defaultValue?: unknown }[]; actions: { row: { key: string }[] } };
    };
    expect(config.source.resourceKey).toBe("dunning");
    expect(config.source.params.levelTexts).toEqual({ 1: "Payment reminder", 2: "First reminder", 3: "Final reminder" });
    expect(config.features.filters).toEqual([expect.objectContaining({ key: "ended", type: "boolean", defaultValue: false })]);
    expect(config.presentation.columns.map((column) => column.key)).toEqual(expect.arrayContaining(["level", "reminders", "next", "marks"]));
    expect(config.features.actions.row.map((action) => action.key)).toEqual(["open", "download", "settle", "writeOff"]);
    const forms = tree.contentWidgets.filter((widget) => widget.widgetType === PhiCmsWidgetType.Form)
      .map((widget) => (widget.config as { formId: string; source: { resourceKey: string } }));
    expect(forms.map((form) => [form.formId, form.source.resourceKey])).toEqual([
      [PHI_BILLING_FORM_IDS.settlementRecord, "settlement"],
      [PHI_BILLING_FORM_IDS.writeOff, "settlement"],
    ]);
  });

  it("edits the billing settings in four Tables, cell by cell, and applies a country's suggestion only after asking", async () => {
    const tree = await loadTree(PHI_BILLING_PAGE_PRESET_KEYS.accountingSettings, PhiBaseRole.Admin);
    const tables = tree.contentWidgets.filter((widget) => widget.widgetType === PhiCmsWidgetType.Table)
      .map((widget) => widget.config as {
        source: { resourceKey: string; params: Record<string, unknown> };
        presentation: { columns: { key: string; editor?: unknown }[] };
        features: { editing?: { mode: string }; actions?: { row: { key: string; confirm?: unknown }[] } };
      });
    expect(tables.map((table) => table.source.resourceKey)).toEqual(["site", "levels", "fees", "suggestions"]);
    const editable = (index: number) => tables[index]!.presentation.columns.filter((column) => column.editor).map((column) => column.key);
    expect(editable(0)).toEqual(["delivery", "dueDays", "series", "interestRate", "feeTaxable"]);
    expect(editable(1)).toEqual(["active", "graceDays", "delivery", "interest"]);
    expect(editable(2)).toEqual(["level1", "level2", "level3"]);
    expect(editable(3)).toEqual([]);
    expect(tables.slice(0, 3).map((table) => table.features.editing?.mode)).toEqual(["cell", "cell", "cell"]);
    expect(tables[3]!.features.actions?.row.map((action) => [action.key, Boolean(action.confirm)])).toEqual([["apply", true]]);
    expect(Object.keys(tables[0]!.source.params)).toEqual(expect.arrayContaining(["conflictText", "noSeriesText", "noteTexts"]));
  });
});
