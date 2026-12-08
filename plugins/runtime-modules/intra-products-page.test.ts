import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { createPhiIntraRuntimeModuleCatalog } from "./area-catalogs/intra";
import {
  compilePhiCmsActiveRouteTable,
  resolvePhiCmsDescriptorCatalog,
  resolvePhiCmsRoutePreset,
} from "./descriptor-compiler";
import { PHI_INTRA_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "./intra/client-data-providers";
import { PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./intra/data-providers";
import { PHI_INTRA_RUNTIME_MODULE_DEFINITION } from "./intra/definition";
import {
  PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY,
  PHI_INTRA_PRODUCTS_PAGE_PRESET_KEY,
  PHI_INTRA_PRODUCTS_RESOURCE_KEY,
  PHI_INTRA_RUNTIME_MODULE_ID,
} from "./intra/ids";
import { PHI_INTRA_RUNTIME_MODULE_ROUTES } from "./intra/presets";
import { PHI_INTRA_PRODUCT_DIRECTORY_ACCESS } from "./intra/customer-file-access";
import { checkPhiPresetTreeContract } from "../../helpers/preset-tree-contract-check";
import { checkPhiPresetTables } from "../../helpers/preset-table-check";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import type { PhiCmsPageNode } from "../../types/cms";
import { validatePhiTableWidgetBinding } from "../../helpers/table-widget-binding";
import { validatePhiRecordWidgetBinding } from "../../helpers/record-widget-binding";
import { createPhiSignalAddress } from "../../types/signals";
import { PHI_TABLE_WIDGET_DEFINITION } from "./core/widgets/table/config";
import { PHI_RECORD_WIDGET_DEFINITION } from "./core/widgets/record/config";

const PRODUCTS_PAGE = {
  id: 23,
  siteId: 3,
  areaMask: 32,
  path: "/products",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 32,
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
} satisfies PhiCmsPageNode;

const accountant = {
  access: "authenticated" as const,
  roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: PhiBaseRole.Accountant }],
  groupClaims: [],
};

async function loadTree() {
  const route = PHI_INTRA_RUNTIME_MODULE_ROUTES.find(
    (entry) => entry.presetKey === PHI_INTRA_PRODUCTS_PAGE_PRESET_KEY,
  );
  return route!.loadTree({
    page: PRODUCTS_PAGE,
    runtime: { locale: { current: "en" }, viewer: accountant },
  } as never);
}

/** The Site's product directory, the Internal Area's own Page (phis-server SERVER_ADDONS.md, products:v1). */
describe("the product directory page", () => {
  it("is a Page of the Internal Area's base Module with a sidebar entry offered to the holders of accounting", () => {
    const entries = createPhiIntraRuntimeModuleCatalog();
    const table = compilePhiCmsActiveRouteTable({
      catalog: resolvePhiCmsDescriptorCatalog(entries),
      area: "intra",
      activeModuleIds: new Set<PhiRuntimeModuleId>([...entries.keys()]),
    });
    const route = resolvePhiCmsRoutePreset(table, "/products") ?? resolvePhiCmsRoutePreset(table, "/phis/ui/products");
    expect(route?.descriptor.presetKey).toBe(PHI_INTRA_PRODUCTS_PAGE_PRESET_KEY);
    expect(route?.descriptor.ownerModuleId).toBe(PHI_INTRA_RUNTIME_MODULE_ID);
    const [navigation] = route?.descriptor.navigation ?? [];
    expect(navigation?.navKey).toBe("intra:sidebar");
    // The Area lets every staff member in; the entry says who Core answers the Page for.
    expect(navigation?.item.accessPolicy).toEqual(PHI_INTRA_PRODUCT_DIRECTORY_ACCESS);
    expect(navigation?.anchor).toBe("main");
    expect(navigation?.item.routePresetKey).toBe(PHI_INTRA_PRODUCTS_PAGE_PRESET_KEY);
    // Bound to Core alone: it has to work with no shop and no Add-on of its own.
    expect(PHI_INTRA_RUNTIME_MODULE_DEFINITION.serverBinding).toEqual({
      providerId: "@phis/server/core",
      requiredCapabilities: [],
    });
  });

  it("holds to the preset tree contract the descriptor compiler throws on", async () => {
    const tree = await loadTree();
    expect(checkPhiPresetTreeContract(tree, { page: PRODUCTS_PAGE, forms: [] })).toEqual([]);
  });

  /*
   * The Table check reads every Table bound to one of them as the Table
   * reads itself in the browser, where a finding leaves the Widget unavailable without a word on the Page:
   * an action the resource does not declare, a resource the Provider does not have, an icon PhiIcon does not
   * know.
   */
  it("checks a Table against its Provider's resource and its icons", async () => {
    const tree = await loadTree();
    const dataProviders = PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS;
    expect(checkPhiPresetTables(tree, { dataProviders })).toEqual([]);
    const table = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/table"))!;
    const config = table.config as { source: Record<string, unknown>; features: { actions: { row: Record<string, unknown>[] } } };
    const withTable = (next: typeof config) => ({
      ...tree,
      contentWidgets: tree.contentWidgets.map((widget) => (widget.id === table.id ? { ...widget, config: next } : widget)),
    });
    const [firstRow, ...rest] = config.features.actions.row;
    const unknownIcon = withTable({
      ...config,
      features: { ...config.features, actions: { ...config.features.actions, row: [{ ...firstRow, icon: "close-circle", display: "icon" }, ...rest] } },
    });
    expect(checkPhiPresetTables(unknownIcon, { dataProviders }).map((finding) => finding.message))
      .toEqual([`Table action "${String(firstRow!.key)}" names the icon "close-circle", which PhiIcon does not know.`]);
    const unknownResource = withTable({ ...config, source: { ...config.source, resourceKey: "nothing" } });
    expect(checkPhiPresetTables(unknownResource, { dataProviders }).map((finding) => finding.message))
      .toEqual([`Table is bound to resource "nothing", which "${String(config.source.providerKey)}" does not declare.`]);
    const undeclaredAction = withTable({
      ...config,
      features: { ...config.features, actions: { ...config.features.actions, row: [...config.features.actions.row, { key: "vanish", label: "Vanish", execution: "provider" }] } },
    });
    expect(checkPhiPresetTables(undeclaredAction, { dataProviders }).length).toBeGreaterThan(0);
    // The contract check, which the compiler also runs while a Site serves the Page, leaves Tables alone.
    expect(checkPhiPresetTreeContract(unknownIcon, { page: PRODUCTS_PAGE, forms: [] })).toEqual([]);
    // A Table on a Provider not handed over is not judged.
    expect(checkPhiPresetTables(unknownIcon, { dataProviders: [] })).toEqual([]);
  });

  it("heads its three narrow answers with an icon, the title as its name and a hint saying what it means", async () => {
    const tree = await loadTree();
    const table = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/table"))!;
    const config = table.config as { presentation: { columns: Record<string, unknown>[] } };
    const heads = Object.fromEntries(config.presentation.columns
      .filter((column) => column.titleDisplay === "icon")
      .map((column) => [column.key, { icon: column.titleIcon, title: column.title, hint: column.description }]));
    expect(heads).toEqual({
      accountRequired: { icon: "user", title: "Account required", hint: "Guests cannot buy it: checkout asks the buyer to sign in." },
      partCount: { icon: "appstore", title: "Bundle parts", hint: "The products a bundle contains." },
      awaitingRelease: {
        icon: "clock",
        title: "Terms waiting",
        hint: "Changed terms -- sale, referral address, free, account -- that wait for release before they apply.",
      },
    });
    // An unknown heading icon is refused where the config is made, as an action's is.
    const unknown = {
      ...tree,
      contentWidgets: tree.contentWidgets.map((widget) => widget.id === table.id
        ? { ...widget, config: { ...config, presentation: { ...config.presentation, columns: config.presentation.columns.map((column) =>
          column.key === "partCount" ? { ...column, titleIcon: "bundle" } : column) } } }
        : widget),
    };
    expect(checkPhiPresetTables(unknown, { dataProviders: PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS }).map((finding) => finding.message))
      .toEqual(['Table column "partCount" names the title icon "bundle", which PhiIcon does not know.']);
  });

  // TABLES.md, "Footer and summary": a Table with a header ends in its footer; without a header it needs none.
  it("wants the footer of a Table that shows its header, and only of that one", async () => {
    const tree = await loadTree();
    const dataProviders = PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS;
    const table = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/table"))!;
    const config = table.config as { presentation: Record<string, unknown> };
    const { footer, ...withoutFooter } = config.presentation;
    expect(footer).toBeDefined();
    const withPresentation = (presentation: Record<string, unknown>) => ({
      ...tree,
      contentWidgets: tree.contentWidgets.map((widget) => (widget.id === table.id ? { ...widget, config: { ...config, presentation } } : widget)),
    });
    const messages = (presentation: Record<string, unknown>) =>
      checkPhiPresetTables(withPresentation(presentation), { dataProviders }).map((finding) => finding.message);
    expect(messages(withoutFooter)).toEqual([expect.stringContaining("Table shows a header and no footer")]);
    expect(messages({ ...withoutFooter, header: true })).toHaveLength(1);
    // No header, no footer: the missing header is the exemption.
    expect(messages({ ...withoutFooter, header: false })).toEqual([]);
    // A header and nothing to count, said why; not beside a footer, and not as an empty reason.
    expect(messages({ ...withoutFooter, footerOmitted: "One setting edited in its cell." })).toEqual([]);
    expect(messages({ ...withoutFooter, footerOmitted: "  " })).toHaveLength(1);
    expect(messages({ ...config.presentation, footerOmitted: "Nothing to count." }))
      .toEqual([expect.stringContaining("states a footer and `footerOmitted`")]);
  });

  it("binds its Table and the terms record to a Provider the Internal Area loads in the browser", async () => {
    const tree = await loadTree();
    const source = { providerKey: PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY, resourceKey: PHI_INTRA_PRODUCTS_RESOURCE_KEY };
    const table = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/table"));
    const record = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/record"));
    expect(table?.config.source).toEqual(source);
    expect(record?.config.source).toEqual(source);
    expect(PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS.map((descriptor) => descriptor.key))
      .toContain(PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY);
    expect(PHI_INTRA_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS.map((definition) => definition.key))
      .toContain(PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY);
    expect(PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY).toBe("@phis/ui/modules/intra/tables/products");
  });

  it("offers each act the Provider declares: the release through its dialog, lock, unlock and the deliverer's release with a question", async () => {
    const tree = await loadTree();
    const table = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/table"));
    const config = table!.config as {
      features: {
        actions: { row: { key: string; execution: string; confirm?: { title: string } }[] };
        filters: { key: string }[];
      };
    };
    const actions = config.features.actions.row;
    expect(actions.map((action) => [action.key, action.execution])).toEqual([
      ["release", "signal"], ["lock", "provider"], ["unlock", "provider"], ["releaseDeliverer", "provider"],
    ]);
    // Only a product an Add-on claimed has a deliverer to release.
    expect(actions.find((action) => action.key === "releaseDeliverer")).toMatchObject({
      disabledWhen: { source: "row", valuePath: "deliverer", operator: "falsy" },
    });
    for (const action of actions.filter((entry) => entry.execution === "provider")) {
      expect(action.confirm?.title).toContain("%1");
    }
    // The dialog is the release's question; the row asks none of its own.
    expect(actions[0]?.confirm).toBeUndefined();
    expect(config.features.filters.map((filter) => filter.key)).toEqual(["supplier", "state", "pendingTerms"]);
    // The picture is a small column of its own, the icon stands ahead of the title: the server's list variants.
    const columns = (table!.config as { presentation: { columns: Record<string, unknown>[] } }).presentation.columns;
    expect(columns.slice(0, 2)).toEqual([
      expect.objectContaining({ key: "picture", fieldKey: "imageListPath", renderer: "image" }),
      expect.objectContaining({ key: "title", fieldKey: "title", imageFieldKey: "iconListPath" }),
    ]);
    const products = PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS.find((descriptor) => descriptor.key === PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY);
    const [resource] = products?.kind === "table" ? products.resources : [];
    // The binding check the Table runs before it queries: actions, filters and the counted footer.
    const parsed = PHI_TABLE_WIDGET_DEFINITION.parseConfig(table!.config as Record<string, unknown>);
    expect(validatePhiTableWidgetBinding(parsed, resource)).toEqual([]);
  });

  it("opens the terms dialog and its record on the release row action, and sets the terms side by side", async () => {
    const tree = await loadTree();
    const [overlay] = tree.overlays;
    const record = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/record"));
    expect(overlay?.config.openActionKey).toBe("release");
    expect(record?.config.openActionKey).toBe("release");
    expect(record?.parentLayoutNodeId).toBe(overlay?.bodyLayoutNodeId);
    const presentation = record!.config.presentation as { columns: number; fields: { fieldKey: string }[] };
    expect(presentation.columns).toBe(2);
    const terms = presentation.fields.map((field) => field.fieldKey).filter((key) => /^(inForce|pending)/.test(key));
    expect(terms).toEqual([
      "inForceSale", "pendingSale",
      "inForceReferralUrl", "pendingReferralUrl",
      "inForceFree", "pendingFree",
      "inForceAccountRequired", "pendingAccountRequired",
      "inForceParts", "pendingParts",
    ]);
  });

  it("releases from the dialog: the footer's Release runs the record's action, and success closes it and reloads the Table", async () => {
    const tree = await loadTree();
    const [overlay] = tree.overlays;
    const table = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/table"))!;
    const record = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/record"))!;
    const commands = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/command-toolbar"))!;
    const overlayAddress = createPhiSignalAddress("cms", overlay!.id);
    const recordAddress = createPhiSignalAddress("cms", record.id);
    const tableAddress = createPhiSignalAddress("cms", table.id);
    type Route = { capabilityId: string; channel: string; action: string; valueType: string; receiver: string };
    const routes = (config: Record<string, unknown>, side: "emits" | "listens") =>
      ((config.signalRoutes as Partial<Record<typeof side, Route[]>>)[side] ?? []).map(
        ({ capabilityId, channel, action, valueType, receiver }) => ({ capabilityId, channel, action, valueType, receiver }));

    // The record runs the Provider's release, named in its own actions, and the binding holds.
    const parsed = PHI_RECORD_WIDGET_DEFINITION.parseConfig(record.config as Record<string, unknown>);
    expect(parsed.actions).toEqual([{ key: "release", mode: "normal" }]);
    const products = PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS.find((descriptor) => descriptor.key === PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY);
    const [resource] = products?.kind === "table" ? products.resources : [];
    expect(validatePhiRecordWidgetBinding(parsed, resource)).toEqual([]);
    // Named after the product it shows.
    expect(parsed.titleFromRecord).toEqual({ template: "Terms: %1", field: "id" });

    // Footer: Cancel closes, Release (primary) sends the action's key to the record's input.
    const buttons = (commands.config as { buttons: { key: string; variant?: string; emits: { capabilityId: string; value?: unknown }[] }[] }).buttons;
    expect(buttons.map((button) => button.key)).toEqual(["cancel", "release"]);
    expect(buttons[1]).toMatchObject({ variant: "primary", emits: [{ capabilityId: "release", value: "release" }] });
    expect(routes(commands.config, "emits")).toEqual([
      { capabilityId: "close", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
      { capabilityId: "release", channel: "action", action: "activate", valueType: "string", receiver: recordAddress },
    ]);
    expect(routes(record.config, "listens")).toContainEqual(
      { capabilityId: "actionActivate", channel: "action", action: "activate", valueType: "string", receiver: recordAddress });

    // Success closes the dialog and reloads the Table, each heard where it goes; the title reaches the Overlay.
    expect(routes(record.config, "emits")).toEqual([
      { capabilityId: "recordTitle", channel: "title", action: "change", valueType: "string", receiver: overlayAddress },
      { capabilityId: "actionSuccess", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
      { capabilityId: "actionSuccess", channel: "reload", action: "activate", valueType: "none", receiver: tableAddress },
    ]);
    expect(routes(overlay!.config, "listens")).toEqual(expect.arrayContaining([
      { capabilityId: "title", channel: "title", action: "change", valueType: "string", receiver: overlayAddress },
      { capabilityId: "close", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
    ]));
    expect(routes(table.config, "listens")).toEqual([
      { capabilityId: "reload", channel: "reload", action: "activate", valueType: "none", receiver: tableAddress },
    ]);
  });

  it("is refused by the preset check where the record's title reaches no Overlay title input", async () => {
    const tree = await loadTree();
    const [overlay] = tree.overlays;
    const listens = (overlay!.config.signalRoutes as { listens: { capabilityId: string }[] }).listens;
    const broken = {
      ...tree,
      overlays: [{
        ...overlay!,
        config: { ...overlay!.config, signalRoutes: { ...(overlay!.config.signalRoutes as object), listens: listens.filter((route) => route.capabilityId !== "title") } },
      }],
    };
    const record = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/record"))!;
    expect(checkPhiPresetTreeContract(broken, { page: PRODUCTS_PAGE, forms: [] }).map((finding) => finding.message)).toEqual([
      `Preset Record "${record.id}" sends its title to Overlay "${overlay!.id}", which has no "title" route on page title/change.`,
    ]);
  });
});
