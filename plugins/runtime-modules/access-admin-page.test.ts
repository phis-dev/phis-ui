import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import {
  PHI_ACCESS_SEND_INTERVAL_MAX_SECONDS,
  PHI_ACCESS_SEND_INTERVAL_MIN_SECONDS,
  PHIS_ACCESS_FIELDS,
  PHIS_ACCESS_MODULE_ID,
  PHIS_ACCESS_RETENTION_MAX_DAYS,
} from "@phis/contracts/access-log";
import { createPhiAdminRuntimeModuleCatalog } from "./area-catalogs/admin";
import {
  compilePhiCmsActiveRouteTable,
  resolvePhiCmsDescriptorCatalog,
  resolvePhiCmsRoutePreset,
} from "./descriptor-compiler";
import { PHI_ACCESS_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./access/data-providers";
import { PHI_ACCESS_RUNTIME_MODULE_DEFINITION } from "./access/definition";
import { PHI_ACCESS_FORM_HANDLER_PROVIDER_DESCRIPTORS } from "./access/form-handlers";
import { PHI_ACCESS_FORM_IDS, PHI_ACCESS_RUNTIME_MODULE_FORMS } from "./access/forms";
import {
  PHI_ACCESS_ADMIN_PAGE_PRESET_KEY,
  PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_ACCESS_RUNTIME_MODULE_ID,
  PHI_ACCESS_TABLE_RESOURCE_KEYS,
} from "./access/ids";
import { PHI_ACCESS_RUNTIME_MODULE_ROUTES } from "./access/presets";
import {
  buildPhiAccessGrantPath,
  PHI_ACCESS_TABLE_PROVIDER_REGISTRATION,
  toPhiAccessGrantRow,
  toPhiAccessSourceRow,
  toPhiAccessStatusRows,
} from "./access/services/table";
import { createPhiDefaultAreaRuntimeModuleIds } from "./area-module-defaults";
import { checkPhiPresetTreeContract } from "../../helpers/preset-tree-contract-check";
import { checkPhiPresetTables } from "../../helpers/preset-table-check";
import { validatePhiTableWidgetBinding } from "../../helpers/table-widget-binding";
import { PHI_TABLE_WIDGET_DEFINITION } from "./core/widgets/table/config";
import { shapePhiFormHandlerRequest } from "../../gateway/form-handler-request";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE, PHI_VIEWER_ACCESS_SITE_ADMIN } from "../../types/access";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import type { PhiCmsPageNode } from "../../types/cms";
import { PHI_CORE_SERVER_BINDING } from "../../types/server-capabilities";

const PAGE = {
  id: 43,
  siteId: 1,
  areaMask: 8,
  path: "/settings/visitor-log",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 8,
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

const route = PHI_ACCESS_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === PHI_ACCESS_ADMIN_PAGE_PRESET_KEY)!;

function refuseCore() {
  const fetchMock = vi.fn(async (input: unknown) => {
    throw new Error(`no Core while the page is built: ${String(input)}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function loadTree() {
  return route.loadTree({ page: PAGE, runtime: { locale: { current: "en" }, site: { key: "site" } } } as never);
}

const provider = PHI_ACCESS_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((entry) => entry.key === PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS.table)!;

function query(resourceKey: string) {
  return PHI_ACCESS_TABLE_PROVIDER_REGISTRATION.query({
    resourceKey,
    query: {},
    locale: "en",
    timeZone: "UTC",
    signal: new AbortController().signal,
  } as never);
}

function readRecord(resourceKey: string, rowIdentity: string | null) {
  return PHI_ACCESS_TABLE_PROVIDER_REGISTRATION.readRecord({
    resourceKey,
    rowIdentity,
    locale: "en",
    timeZone: "UTC",
    signal: new AbortController().signal,
  });
}

function answer(body: unknown, status = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const OVERVIEW = {
  moduleActive: true,
  hasGrant: false,
  recording: false,
  settings: { sendIntervalSeconds: 10, retentionDays: 7, burstAddressPerMinute: 120, burstPrefixPerMinute: 600 },
  limits: {},
  sources: [{
    id: 4, kind: 1, origin: "single", label: "Site", lastAt: 1_797_000_000_000, oldestTs: null,
    lagging: true, dropped: 2, accepted: 90, rejected: 1, foreign: 3,
  }],
};

const GRANTS = {
  addons: [
    { addonId: "@phis/visits", fields: ["ipPrefix", "visitorKey"], holdsGrant: true, granted: ["ipPrefix"], effective: ["ipPrefix"], awaiting: ["visitorKey"], grantedAt: "2026-12-17T08:00:00.000Z", grantedByUserId: 3 },
    { addonId: "@acme/stats", fields: ["userAgent"], holdsGrant: false, granted: [], effective: [], awaiting: ["userAgent"], grantedAt: null, grantedByUserId: null },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Admin -> Settings -> Visitor log (phis-server `/api/site/admin/access-records`, Site Admin only). */
describe("the visitor log Module", () => {
  it("has the id Core reads, and is bound to Core alone, in the Admin Area only, off until a Site chooses it", () => {
    expect(PHI_ACCESS_RUNTIME_MODULE_ID).toBe(PHIS_ACCESS_MODULE_ID);
    expect(PHI_ACCESS_RUNTIME_MODULE_DEFINITION.eligibleAreas).toEqual(["admin"]);
    expect(PHI_ACCESS_RUNTIME_MODULE_DEFINITION.serverBinding).toBe(PHI_CORE_SERVER_BINDING);
    expect(createPhiDefaultAreaRuntimeModuleIds("admin")).not.toContain(PHI_ACCESS_RUNTIME_MODULE_ID);
  });

  it("is a Settings entry of the Admin, offered to Site Admins, reached at its address once the Module is active", () => {
    const entries = createPhiAdminRuntimeModuleCatalog();
    expect(entries.has(PHI_ACCESS_RUNTIME_MODULE_ID as PhiRuntimeModuleId)).toBe(true);
    const table = compilePhiCmsActiveRouteTable({
      catalog: resolvePhiCmsDescriptorCatalog(entries),
      area: "admin",
      activeModuleIds: new Set<PhiRuntimeModuleId>([...entries.keys()]),
    });
    const resolved = resolvePhiCmsRoutePreset(table, "/phis/ui/settings/visitor-log");
    expect(resolved?.descriptor.presetKey).toBe(PHI_ACCESS_ADMIN_PAGE_PRESET_KEY);
    expect(resolved?.descriptor.ownerModuleId).toBe(PHI_ACCESS_RUNTIME_MODULE_ID);
    const [navigation] = route.navigation ?? [];
    expect(navigation).toMatchObject({ navKey: "admin:sidebar", anchor: "settings" });
    expect(navigation?.item.accessPolicy).toEqual(PHI_VIEWER_ACCESS_SITE_ADMIN);
  });

  it("holds to the preset contract and binds its Tables and Forms to what the Provider declares", async () => {
    const fetchMock = refuseCore();
    const tree = await loadTree();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(checkPhiPresetTreeContract(tree, { page: PAGE, forms: PHI_ACCESS_RUNTIME_MODULE_FORMS })).toEqual([]);
    expect(checkPhiPresetTables(tree, { dataProviders: PHI_ACCESS_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
    const tables = tree.contentWidgets.filter((widget) => widget.widgetType.endsWith("/table"));
    expect(tables.map((table) => (table.config.source as { resourceKey: string }).resourceKey)).toEqual(["status", "sources", "grants"]);
    for (const table of tables) {
      const parsed = PHI_TABLE_WIDGET_DEFINITION.parseConfig(table.config as Record<string, unknown>);
      const resource = provider.resources.find((entry) => entry.resourceKey === parsed.source!.resourceKey)!;
      expect(validatePhiTableWidgetBinding(parsed, resource)).toEqual([]);
    }
  });

  it("shows the settings Form on its record and the grant Form in a dialog the row action opens", async () => {
    refuseCore();
    const tree = await loadTree();
    const forms = tree.contentWidgets.filter((widget) => widget.widgetType.endsWith("/form"));
    expect(forms.map((form) => form.config.formId).sort()).toEqual([PHI_ACCESS_FORM_IDS.grant, PHI_ACCESS_FORM_IDS.settings].sort());
    const settings = forms.find((form) => form.config.formId === PHI_ACCESS_FORM_IDS.settings)!;
    expect(settings.config).toMatchObject({
      source: { providerKey: PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS.table, resourceKey: PHI_ACCESS_TABLE_RESOURCE_KEYS.settings },
      submit: "inline",
      execution: { mode: "handler" },
    });
    const grant = forms.find((form) => form.config.formId === PHI_ACCESS_FORM_IDS.grant)!;
    expect(grant.config).toMatchObject({
      source: { providerKey: PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS.table, resourceKey: PHI_ACCESS_TABLE_RESOURCE_KEYS.grant },
      openActionKey: "grant",
    });
    expect(tree.overlays.map((overlay) => (overlay.config as { openActionKey?: string }).openActionKey)).toEqual(["grant"]);
    const grants = tree.contentWidgets.find((widget) => (widget.config.source as { resourceKey?: string } | undefined)?.resourceKey === "grants")!;
    const rows = (grants.config as { features: { actions: { row: { key: string; execution: string }[] } } }).features.actions.row;
    expect(rows.map((action) => [action.key, action.execution])).toEqual([["grant", "signal"], ["revoke", "provider"]]);
    // A grant reloads the Add-ons and the three checks.
    const emits = (grant.config.signalRoutes as { emits: { routeKey: string }[] }).emits;
    expect(emits.filter((entry) => entry.routeKey.startsWith("overlayGrant-reload-"))).toHaveLength(2);
  });

  it("states Core's bounds in the settings Form and relays it to Core's settings route", () => {
    const form = PHI_ACCESS_RUNTIME_MODULE_FORMS.find((entry) => entry.formId === PHI_ACCESS_FORM_IDS.settings)!;
    const bounds = Object.fromEntries(form.descriptor.fields.map((field) => [field.key, field.validation?.[1]?.config]));
    expect(bounds).toEqual({
      sendIntervalSeconds: { min: PHI_ACCESS_SEND_INTERVAL_MIN_SECONDS, max: PHI_ACCESS_SEND_INTERVAL_MAX_SECONDS, integer: true },
      retentionDays: { min: 1, max: PHIS_ACCESS_RETENTION_MAX_DAYS, integer: true },
      burstAddressPerMinute: { min: 1, max: 1_000_000, integer: true },
      burstPrefixPerMinute: { min: 1, max: 1_000_000, integer: true },
    });
    expect(PHI_ACCESS_FORM_HANDLER_PROVIDER_DESCRIPTORS.find((entry) => entry.handlerKey === form.submitHandlerKey)).toMatchObject({
      method: "PUT",
      upstreamPath: "/api/site/admin/access-records",
      transport: "relay",
      credentialPolicy: "site-session",
    });
  });

  it("relays the grant to the Add-on's own address with the fields as the body", () => {
    const form = PHI_ACCESS_RUNTIME_MODULE_FORMS.find((entry) => entry.formId === PHI_ACCESS_FORM_IDS.grant)!;
    const handler = PHI_ACCESS_FORM_HANDLER_PROVIDER_DESCRIPTORS.find((entry) => entry.handlerKey === form.submitHandlerKey)!;
    expect(handler).toMatchObject({ method: "PUT", upstreamPath: "/api/site/admin/access-log-grants/{addonId}" });
    expect(shapePhiFormHandlerRequest({ upstreamPath: handler.upstreamPath, values: { addonId: "@phis/visits", fields: ["ipPrefix"] } }))
      .toEqual({ path: "/api/site/admin/access-log-grants/%40phis%2Fvisits", body: { fields: ["ipPrefix"] } });
    const options = form.descriptor.fields.find((field) => field.key === "fields")!.options!.map((option) => option.value);
    expect(options).toEqual([...PHIS_ACCESS_FIELDS]);
  });

  it("reads Core's rows: the checks, the sources with their times as dates, the Add-ons with their fields", () => {
    expect(toPhiAccessStatusRows({ moduleActive: true, hasGrant: false, recording: false })).toEqual([
      { id: "moduleActive", state: "yes" },
      { id: "grant", state: "no" },
      { id: "recording", state: "no" },
    ]);
    expect(toPhiAccessSourceRow(OVERVIEW.sources[0]!)).toEqual({
      id: "4", origin: "single", label: "Site", lastAt: new Date(1_797_000_000_000).toISOString(), oldestTs: null,
      lagging: true, accepted: 90, rejected: 1, foreign: 3, dropped: 2,
    });
    expect(toPhiAccessGrantRow(GRANTS.addons[0]!)).toMatchObject({ addonId: "@phis/visits", fields: ["ipPrefix", "visitorKey"], awaiting: ["visitorKey"], holdsGrant: true });
    expect(buildPhiAccessGrantPath("@phis/visits")).toBe("/api/site/admin/access-log-grants/%40phis%2Fvisits");
  });

  it("lists the checks, the sources and the Add-ons from Core's routes with the viewer's session", async () => {
    const overview = answer(OVERVIEW);
    expect(await query("status")).toMatchObject({ total: 3 });
    expect(await query("sources")).toMatchObject({ total: 1, rows: [{ origin: "single", lagging: true }] });
    const [url, init] = overview.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/site/admin/access-records");
    expect(init.credentials).toBe("include");
    const grants = answer(GRANTS);
    expect(await query("grants")).toMatchObject({ total: 2 });
    expect((grants.mock.calls[0] as unknown as [string])[0]).toBe("/api/site/admin/access-log-grants");
  });

  it("opens the settings Form on Core's four numbers, and refuses an answer that is not", async () => {
    answer(OVERVIEW);
    await expect(readRecord("settings", null)).resolves.toEqual({
      id: "settings", sendIntervalSeconds: 10, retentionDays: 7, burstAddressPerMinute: 120, burstPrefixPerMinute: 600,
    });
    answer({ ...OVERVIEW, settings: { sendIntervalSeconds: "10" } });
    await expect(readRecord("settings", null)).rejects.toThrow("not in the shape Core states");
  });

  it("opens the grant dialog on what is in effect, or on what the Add-on asks where it holds no grant", async () => {
    answer(GRANTS);
    await expect(readRecord("grant", "@phis/visits")).resolves.toEqual({ addonId: "@phis/visits", addon: "@phis/visits", fields: ["ipPrefix"] });
    await expect(readRecord("grant", "@acme/stats")).resolves.toEqual({ addonId: "@acme/stats", addon: "@acme/stats", fields: ["userAgent"] });
    await expect(readRecord("grant", "@acme/none")).rejects.toThrow("No Add-on");
  });

  it("withdraws a grant with a DELETE on the Add-on's address", async () => {
    const fetchMock = answer({ revoked: true });
    const result = await PHI_ACCESS_TABLE_PROVIDER_REGISTRATION.mutate({
      kind: "action",
      resourceKey: "grants",
      actionKey: "revoke",
      rowIdentity: "@phis/visits",
      selectedRowIdentities: [],
      query: {},
      locale: "en",
      timeZone: "UTC",
      signal: new AbortController().signal,
    } as never);
    expect(result).toMatchObject({ status: "accepted", invalidation: "view" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/site/admin/access-log-grants/%40phis%2Fvisits");
    expect(init.method).toBe("DELETE");
  });

  it("shows Core's refusal as the Table's error, as it says it", async () => {
    answer({ error: "Site Admin only." }, 403);
    await expect(query("sources")).rejects.toThrow("Site Admin only.");
  });
});
