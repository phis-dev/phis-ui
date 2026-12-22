import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { createPhiAccountingRuntimeModuleCatalog } from "./area-catalogs/accounting";
import {
  compilePhiCmsActiveRouteTable,
  resolvePhiCmsActiveNavigationSurfaces,
  resolvePhiCmsDescriptorCatalog,
  resolvePhiCmsRoutePreset,
} from "./descriptor-compiler";
import { PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./taxes/data-providers";
import { PHI_TAXES_RUNTIME_MODULE_DEFINITION } from "./taxes/definition";
import { PHI_TAXES_FORM_IDS, PHI_TAXES_PAGE_PRESET_KEYS, PHI_TAXES_RUNTIME_MODULE_ID } from "./taxes/ids";
import { PHI_TAXES_RUNTIME_MODULE_ROUTES } from "./taxes/presets";
import { PHI_TAXES_RUNTIME_MODULE_FORMS } from "./taxes/forms";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "../../components/forms/form-provider-contract";
import { createPhiDefaultAreaRuntimeModuleIds } from "./area-module-defaults";
import { checkPhiPresetTreeContract } from "../../helpers/preset-tree-contract-check";
import { checkPhiPresetTables } from "../../helpers/preset-table-check";
import { checkPhiPresetForms } from "../../helpers/preset-form-check";
import { checkPhiPresetTextSources } from "../../helpers/preset-text-source-check";
import { checkPhiRouteAddresses } from "../../helpers/route-address-check";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PhiCmsWidgetType } from "../../constants/cms-widget-types";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import type { PhiCmsPageNode } from "../../types/cms";
import { PHI_CORE_SERVER_BINDING } from "../../types/server-capabilities";

const page = (path: string) => ({
  id: 44,
  siteId: 1,
  areaMask: 16,
  path,
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 16,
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
/** An Accountant at Manager on Core's ladder `@phis/server/core:accounting`: who defines the taxes. */
const MANAGER = { roleFlags: PhiBaseRole.Accountant, accountingLevel: 15 };

const KEYS = PHI_TAXES_PAGE_PRESET_KEYS;
const PATHS = {
  [KEYS.journal]: "/taxes/journal",
  [KEYS.report]: "/taxes/report",
  [KEYS.recordings]: "/taxes/failed-recordings",
  [KEYS.settings]: "/settings/taxes",
} as const;
type PresetKey = keyof typeof PATHS;
const DAILY_PAGES = [KEYS.journal, KEYS.report, KEYS.recordings] as const;

async function loadTree(presetKey: PresetKey, who: number | typeof MANAGER) {
  const route = PHI_TAXES_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === presetKey);
  const asked = typeof who === "number" ? viewer(who) : viewer(who.roleFlags, who.accountingLevel);
  return route!.loadTree({ page: page(PATHS[presetKey]), runtime: { locale: { current: "en" }, viewer: asked } } as never);
}

function accounting(withTaxes = true) {
  const entries = createPhiAccountingRuntimeModuleCatalog();
  const catalog = resolvePhiCmsDescriptorCatalog(entries);
  const activeModuleIds = new Set<PhiRuntimeModuleId>(
    [...entries.keys()].filter((moduleId) => withTaxes || moduleId !== PHI_TAXES_RUNTIME_MODULE_ID),
  );
  const routeTable = compilePhiCmsActiveRouteTable({ catalog, area: "accounting", activeModuleIds });
  return { catalog, activeModuleIds, routeTable };
}

const widgetsOf = (tree: Awaited<ReturnType<typeof loadTree>>, type: string) =>
  tree.contentWidgets.filter((widget) => widget.widgetType === type);
const openKeys = (tree: Awaited<ReturnType<typeof loadTree>>) =>
  tree.overlays.map((overlay) => (overlay.config as { openActionKey?: string }).openActionKey);
/** A Table of the tree by the Provider resource it reads. */
const tableOf = (tree: Awaited<ReturnType<typeof loadTree>>, resourceKey: string) =>
  widgetsOf(tree, PhiCmsWidgetType.Table).find((widget) =>
    (widget.config as { source: { resourceKey: string } }).source.resourceKey === resourceKey)!;

/** The Core module "Taxes" (phis-server TAXES.md, "Admin routes"; owner, 2026-12-06), built as Billing is. */
describe("the Taxes Module", () => {
  it("is a Core module of the Accounting Area, off until a Site switches it on", () => {
    expect(PHI_TAXES_RUNTIME_MODULE_DEFINITION.eligibleAreas).toEqual(["accounting"]);
    expect(PHI_TAXES_RUNTIME_MODULE_DEFINITION.serverBinding).toBe(PHI_CORE_SERVER_BINDING);
    expect(createPhiDefaultAreaRuntimeModuleIds("accounting")).not.toContain(PHI_TAXES_RUNTIME_MODULE_ID);
    const { routeTable } = accounting();
    for (const [presetKey, path] of Object.entries(PATHS)) {
      expect(resolvePhiCmsRoutePreset(routeTable, `/phis/ui${path}`)?.descriptor.presetKey).toBe(presetKey);
    }
    // A Page is never a folder: nothing answers on the container's address.
    expect(resolvePhiCmsRoutePreset(routeTable, "/phis/ui/taxes")?.descriptor.presetKey).toBeUndefined();
    // Rates, Changes and Sources are panels of Settings > Taxes now; their own addresses are gone.
    for (const gone of ["/taxes/rates", "/taxes/changes", "/taxes/sources"]) {
      expect(resolvePhiCmsRoutePreset(routeTable, `/phis/ui${gone}`)?.descriptor.presetKey).toBeUndefined();
    }
    expect(checkPhiRouteAddresses(PHI_TAXES_RUNTIME_MODULE_ROUTES)).toEqual([]);
  });

  it("hangs its daily Pages in one sidebar container for Admin and Accountant, and one page Taxes under Settings for a Manager", () => {
    const { catalog, activeModuleIds, routeTable } = accounting();
    const surface = resolvePhiCmsActiveNavigationSurfaces({ catalog, area: "accounting", activeModuleIds, routeTable })
      .find(({ navKey }) => navKey === "accounting:sidebar")!;
    const entries = surface.items.map((item) => [item.label.defaultMessage, item.children.map((child) => child.label.defaultMessage)]);
    expect(entries).toContainEqual(["Taxes", ["Journal", "Report", "Failed recordings"]]);
    const settingsEntries = entries.find(([label]) => label === "Settings")?.[1] as string[];
    expect(settingsEntries).toContain("Taxes");
    for (const gone of ["Rates", "Changes", "Sources"]) expect(settingsEntries).not.toContain(gone);

    const staff = { access: "roles", providerId: PHI_CORE_ROLE_PROVIDER_ID, allowedRoleFlags: PhiBaseRole.Accountant };
    const manager = { access: "levels", ladder: ACCOUNTING_LADDER, minLevel: 15 };
    const routeOf = (presetKey: string) => PHI_TAXES_RUNTIME_MODULE_ROUTES.find((route) => route.presetKey === presetKey)!;
    const [container] = routeOf(KEYS.journal).navigation!;
    expect(container!.anchor).toBe("main");
    expect(container!.item.accessPolicy).toEqual(staff);
    expect(container!.item.folderTarget).toBe(container!.item.children![0]!.itemKey);
    expect(container!.item.children!.map((child) => [child.routePresetKey, child.accessPolicy])).toEqual(
      DAILY_PAGES.map((presetKey) => [presetKey, staff]),
    );
    expect([KEYS.report, KEYS.recordings].every((presetKey) => routeOf(presetKey).navigation?.length === 0)).toBe(true);
    expect(routeOf(KEYS.settings).navigation?.map((injection) => [injection.anchor, injection.item.accessPolicy])).toEqual([["settings", manager]]);
    expect(PHI_TAXES_RUNTIME_MODULE_ROUTES).toHaveLength(4);
  });

  it("leaves the sidebar as it was while the Module is off", () => {
    const { catalog, activeModuleIds, routeTable } = accounting(false);
    const surface = resolvePhiCmsActiveNavigationSurfaces({ catalog, area: "accounting", activeModuleIds, routeTable })
      .find(({ navKey }) => navKey === "accounting:sidebar")!;
    expect(surface.items.map((item) => item.label.defaultMessage)).not.toContain("Taxes");
    expect(resolvePhiCmsRoutePreset(routeTable, "/phis/ui/taxes/rates")).toBeNull();
  });

  it.each(Object.keys(PATHS) as PresetKey[])("builds %s to the preset contracts, its Tables to the Provider's resources", async (presetKey) => {
    const tree = await loadTree(presetKey, presetKey === KEYS.settings ? MANAGER : PhiBaseRole.Accountant);
    expect(checkPhiPresetTreeContract(tree, { page: page(PATHS[presetKey]), forms: PHI_TAXES_RUNTIME_MODULE_FORMS })).toEqual([]);
    expect(checkPhiPresetTables(tree, { dataProviders: PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
    expect(checkPhiPresetTextSources(tree)).toEqual([]);
  });

  it("says to a Maintainer that the pages are not theirs, and to an Accountant below Manager that the tax settings are not", async () => {
    for (const presetKey of [...DAILY_PAGES, KEYS.settings]) {
      const tree = await loadTree(presetKey, PhiBaseRole.Maintainer);
      expect(tree.contentWidgets.map((widget) => widget.widgetType)).toEqual([PhiCmsWidgetType.SimpleText]);
      expect(tree.overlays).toEqual([]);
    }
    for (const who of [PhiBaseRole.Accountant, { roleFlags: PhiBaseRole.Accountant, accountingLevel: 7 }]) {
      const tree = await loadTree(KEYS.settings, who);
      expect(tree.contentWidgets.map((widget) => widget.widgetType)).toEqual([PhiCmsWidgetType.SimpleText]);
      expect(tree.overlays).toEqual([]);
    }
  });

  it("lays out Settings > Taxes as Collapsible panels, each with its (i), the parts' dialogs beside them", async () => {
    const tree = await loadTree(KEYS.settings, MANAGER);
    const collapsible = tree.layoutNodes.find((node) => Array.isArray((node.config as { slotTitles?: unknown }).slotTitles))!;
    const config = collapsible.config as { slotTitles: string[]; slotDescriptions: string[]; accordion: boolean };
    expect(config.slotTitles).toEqual(["Rates", "Registrations", "Changes", "Rate sources", "Schedule"]);
    expect(config.slotDescriptions.every((text) => text.length > 0)).toBe(true);
    expect(config.accordion).toBe(true);
    expect(widgetsOf(tree, PhiCmsWidgetType.Table).map((widget) => (widget.config as { source: { resourceKey: string } }).source.resourceKey))
      .toEqual(["rates", "registrations", "changes", "sources", "presets"]);
    expect(openKeys(tree)).toEqual(["open", "replace", "close", "add", "end", "confirmOn", "reject", "import", "preview"]);
    // The panel carries the title; a Table alone in its panel states none of its own.
    expect((tableOf(tree, "rates").config as { presentation: { title?: string } }).presentation.title).toBeUndefined();
    // The Admin sees the same page.
    expect(openKeys(await loadTree(KEYS.settings, PhiBaseRole.Admin))).toEqual(openKeys(tree));
  });

  it("proposes a new row, a change and closing a row and adds and ends registrations on Rates, in dialogs of its Forms", async () => {
    const tree = await loadTree(KEYS.settings, MANAGER);
    const rates = tableOf(tree, "rates").config as { features: { actions: { toolbar: { key: string }[]; row: { key: string }[] } } };
    expect(rates.features.actions.toolbar.map((action) => action.key)).toEqual(["open"]);
    expect(rates.features.actions.row.map((action) => action.key)).toEqual(["replace", "close"]);
    // The change opens on the row's values, not its day; every dialog says what its save did.
    const forms = widgetsOf(tree, PhiCmsWidgetType.Form).map((widget) => widget.config as {
      formId: string;
      source: { resourceKey: string } | null;
      feedback: { successText?: unknown };
    });
    expect(forms.find((form) => form.formId === PHI_TAXES_FORM_IDS.changeReplace)!.source?.resourceKey).toBe("rate-change");
    expect(forms.find((form) => form.formId === PHI_TAXES_FORM_IDS.changeClose)!.source?.resourceKey).toBe("rates");
    const ratesForms = [PHI_TAXES_FORM_IDS.changeOpen, PHI_TAXES_FORM_IDS.changeReplace, PHI_TAXES_FORM_IDS.changeClose,
      PHI_TAXES_FORM_IDS.registrationAdd, PHI_TAXES_FORM_IDS.registrationEnd] as string[];
    expect(forms.filter((form) => ratesForms.includes(form.formId)).every((form) => typeof form.feedback.successText === "string")).toBe(true);
  });

  it("sends each route only the fields Core takes, its days on the date field and the record's line shown, not sent", () => {
    /*
     * phis-server POST .../profiles/:key/changes refuses any other field for a kind; the other routes
     * ignore one. A `{name}` of the path (`profile`, `id`) leaves the body. A line naming the record is a
     * `display` field, which the submit leaves out.
     */
    const taken = {
      [PHI_TAXES_FORM_IDS.changeOpen]: ["kind", "country", "region", "category", "taxability", "rate", "jurisdiction", "label", "flags", "validFrom", "validTo"],
      [PHI_TAXES_FORM_IDS.changeReplace]: ["kind", "rateId", "validFrom", "rate", "taxability", "label", "jurisdiction", "flags"],
      [PHI_TAXES_FORM_IDS.changeClose]: ["kind", "rateId", "validTo"],
      [PHI_TAXES_FORM_IDS.changeConfirm]: ["effectiveOn"],
      [PHI_TAXES_FORM_IDS.changeReject]: ["reason"],
      [PHI_TAXES_FORM_IDS.registrationEnd]: ["expiresAt"],
      [PHI_TAXES_FORM_IDS.presetImport]: ["source", "preset", "from", "sourced"],
    };
    const shown = {
      [PHI_TAXES_FORM_IDS.changeReplace]: ["summary"],
      [PHI_TAXES_FORM_IDS.changeClose]: ["summary"],
      [PHI_TAXES_FORM_IDS.changeConfirm]: ["summary"],
      [PHI_TAXES_FORM_IDS.changeReject]: ["summary"],
      [PHI_TAXES_FORM_IDS.registrationEnd]: ["jurisdiction"],
      [PHI_TAXES_FORM_IDS.presetImport]: ["label"],
    } as Record<string, string[]>;
    for (const [formId, fields] of Object.entries(taken)) {
      const descriptor = PHI_TAXES_RUNTIME_MODULE_FORMS.find((form) => form.formId === formId)!.descriptor;
      const display = (field: { fieldProviderKey: string }) => field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.display;
      const path = ["profile", "id"];
      expect(descriptor.fields.filter((field) => !display(field)).map((field) => field.key)
        .filter((key) => !path.includes(key)).sort()).toEqual([...fields].sort());
      expect(descriptor.fields.filter(display).map((field) => field.key)).toEqual(shown[formId] ?? []);
      const flags = descriptor.fields.find((field) => field.key === "flags");
      if (flags) expect(flags.fieldProviderKey).toBe(PHI_FORM_FIELD_PROVIDER_KEYS.checkboxGroup);
    }
    const days = PHI_TAXES_RUNTIME_MODULE_FORMS.flatMap((form) => form.descriptor.fields)
      .filter((field) => ["validFrom", "validTo", "effectiveOn", "activeFrom", "expiresAt", "from"].includes(field.key));
    expect(days.length).toBeGreaterThan(0);
    expect(days.every((field) => field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.date)).toBe(true);
  });

  it("confirms a change after asking, confirms it on another day and rejects it in dialogs", async () => {
    const tree = await loadTree(KEYS.settings, MANAGER);
    const table = tableOf(tree, "changes");
    const config = table.config as { features: { actions: { row: { key: string; confirm?: unknown }[] }; filters: { key: string }[] } };
    expect(config.features.actions.row.map((action) => action.key)).toEqual(["confirm", "confirmOn", "reject"]);
    expect(config.features.actions.row[0]!.confirm).toBeDefined();
    expect(config.features.filters.map((filter) => filter.key)).toEqual(["profile", "state"]);
    // Confirming on another day says what the plain Confirm says, with the count Core answers.
    const confirmOn = widgetsOf(tree, PhiCmsWidgetType.Form)
      .map((widget) => widget.config as { formId: string; feedback: { successText?: unknown } })
      .find((form) => form.formId === PHI_TAXES_FORM_IDS.changeConfirm)!;
    expect(confirmOn.feedback.successText).toEqual({
      template: "Confirmed. %1 sales were recorded at the old row since that day: correcting them is the accountant's decision.",
      params: ["recordedSince"],
      otherwise: "Confirmed.",
    });
  });

  it("checks the sources now after asking, previews a preset's rows and imports it", async () => {
    const tree = await loadTree(KEYS.settings, MANAGER);
    const sources = tableOf(tree, "sources").config as { features: { actions: { toolbar: { key: string }[] } } };
    expect(sources.features.actions.toolbar.map((action) => action.key)).toEqual(["sync"]);
    const presets = tableOf(tree, "presets").config as { features: { actions: { row: { key: string }[] } } };
    expect(presets.features.actions.row.map((action) => action.key)).toEqual(["preview", "import"]);
    expect(widgetsOf(tree, PhiCmsWidgetType.Record)).toHaveLength(1);
  });

  it("disables Check now while the sources Table counts no source, and leaves it ready until it has counted", async () => {
    const tree = await loadTree(KEYS.settings, MANAGER);
    const table = tableOf(tree, "sources");
    const config = table.config as { features: { actions: { toolbar: { key: string; disabledWhen?: unknown }[] } } };
    const sync = config.features.actions.toolbar.find((action) => action.key === "sync")!;
    expect(sync.disabledWhen).toEqual({
      source: "widget",
      widgetAddress: `cms:${table.id}`,
      valuePath: "totalRows",
      operator: "falsy",
      whenUnavailable: "not-matched",
      reason: "No Add-on supplies a rate source yet.",
    });
  });

  it("lists the journal with a transaction's record, the report with its CSV and the failed recordings with Retry", async () => {
    const journal = await loadTree(KEYS.journal, PhiBaseRole.Accountant);
    expect(openKeys(journal)).toEqual(["view"]);
    const report = await loadTree(KEYS.report, PhiBaseRole.Accountant);
    const reportTable = widgetsOf(report, PhiCmsWidgetType.Table)[0]!.config as { features: { actions: { toolbar: { key: string }[] } } };
    expect(reportTable.features.actions.toolbar.map((action) => action.key)).toEqual(["csv"]);
    const recordings = await loadTree(KEYS.recordings, PhiBaseRole.Accountant);
    const recordingsTable = widgetsOf(recordings, PhiCmsWidgetType.Table)[0]!.config as { features: { actions: { row: { key: string }[] } } };
    expect(recordingsTable.features.actions.row.map((action) => action.key)).toEqual(["retry"]);
  });

  it("lists the sources once, dragged into their order with Check now beside, and sets the schedule in a Form", async () => {
    const tree = await loadTree(KEYS.settings, MANAGER);
    const table = tableOf(tree, "sources").config as {
      features: { rowReordering?: { enabled?: boolean }; actions: { toolbar: { key: string; disabledWhen?: unknown }[] } };
    };
    expect(table.features.rowReordering?.enabled).toBe(true);
    expect(table.features.actions.toolbar.map((action) => action.key)).toEqual(["sync"]);
    expect(table.features.actions.toolbar[0]!.disabledWhen).toMatchObject({
      source: "widget", valuePath: "totalRows", operator: "falsy", reason: "No Add-on supplies a rate source yet.",
    });
    const forms = widgetsOf(tree, PhiCmsWidgetType.Form).map((widget) => (widget.config as { formId: string }).formId);
    expect(forms).toContain(PHI_TAXES_FORM_IDS.schedule);
  });

  it("registers Forms that pass the preset Form checks", () => {
    expect(checkPhiPresetForms(PHI_TAXES_RUNTIME_MODULE_FORMS)).toEqual([]);
  });
});

describe("the Taxes Settings tables after a write", () => {
  it("are read again wherever the write reaches", async () => {
    const tree = await loadTree(KEYS.settings, MANAGER);
    const table = (resourceKey: string) => tableOf(tree, resourceKey);
    const rates = `cms:${table("rates").id}`;
    const changes = `cms:${table("changes").id}`;
    const reloadedBy = (formId: string) => {
      const form = widgetsOf(tree, PhiCmsWidgetType.Form).find((widget) => (widget.config as { formId: string }).formId === formId)!;
      const emits = (form.config as { signalRoutes: { emits: Array<{ channel: string; receiver: string }> } }).signalRoutes.emits;
      return emits.filter((route) => route.channel === "reload").map((route) => route.receiver);
    };
    expect(reloadedBy(PHI_TAXES_FORM_IDS.changeOpen)).toEqual([changes]);
    expect(reloadedBy(PHI_TAXES_FORM_IDS.changeReplace)).toEqual([changes]);
    expect(reloadedBy(PHI_TAXES_FORM_IDS.changeClose)).toEqual([changes]);
    expect(reloadedBy(PHI_TAXES_FORM_IDS.changeConfirm)).toEqual([changes, rates]);
    expect(reloadedBy(PHI_TAXES_FORM_IDS.presetImport)).toEqual([rates, changes]);
    const emitted = (resourceKey: string) =>
      (table(resourceKey).config as { signalRoutes: { emits?: Array<{ capabilityId: string; receiver: string }> } }).signalRoutes.emits
        ?.filter((route) => route.capabilityId === "mutationChange").map((route) => route.receiver);
    expect(emitted("changes")).toEqual([rates]);
    expect(emitted("sources")).toEqual([rates, changes]);
  });
});
