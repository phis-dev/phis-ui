import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PhisThreadKind, PhisThreadReaderFlag, PhisThreadStatus } from "../../constants/threads";
import { PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS, PHI_SITE_MEMBER_SEARCH_MIN_CHARS } from "../../constants/core-data-provider-keys";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiCmsPageNode } from "../../types/cms";
import { checkPhiPresetTables } from "../../helpers/preset-table-check";
import { checkPhiPresetTreeContract } from "../../helpers/preset-tree-contract-check";
import { validatePhiTableWidgetBinding } from "../../helpers/table-widget-binding";
import { PHI_TABLE_WIDGET_DEFINITION } from "./core/widgets/table/config";
import { PHI_THREADS_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./threads/data-providers";
import { PHI_CUSTOMER_FILE_DATA_PROVIDER_KEYS } from "../../constants/customer-file";
import { PHI_SITE_ADDRESS_ITEM_RENDERER_KEY } from "../../constants/site-address";
import { PHI_INTRA_RUNTIME_MODULE_ROUTES } from "./intra/presets";
import {
  PHI_INTRA_CUSTOMER_FILE_PAGE_PRESET_KEY,
  PHI_INTRA_ENTITLEMENTS_DATA_PROVIDER_KEY,
  PHI_INTRA_FORM_IDS,
} from "./intra/ids";
import { PHI_INTRA_CUSTOMER_FILE_ACCESS } from "./intra/customer-file-access";
import { PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./intra/data-providers";
import { PHI_INTRA_RUNTIME_MODULE_FORMS } from "./intra/forms";
import {
  PHI_INTRA_ENTITLEMENTS_TABLE_PROVIDER_REGISTRATION,
  readPhiIntraEntitlementProductOptions,
  toPhiIntraEntitlementDeliveryRecord,
} from "./intra/services/entitlements-table";
import { PHI_THREADS_RUNTIME_MODULE_ROUTES } from "./threads/presets";
import { createPhiThreadsControllerAddress } from "../../constants/threads-controller-address";
import { PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../components/regions/presets/phi-base-page-layout";
import {
  buildPhiCustomerFilePath,
  toPhiCustomerFilePersonRow,
  toPhiCustomerFileThreadRows,
} from "./threads/services/customer-file-table";

const PAGE = {
  id: 41,
  siteId: 1,
  areaMask: 4,
  path: "/customer-file",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 4,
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

const viewer = (flags: number) => ({
  access: "authenticated" as const,
  roleClaims: flags ? [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags }] : [],
  groupClaims: [],
});

const ROUTE = PHI_INTRA_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === PHI_INTRA_CUSTOMER_FILE_PAGE_PRESET_KEY)!;

/*
 * The Site's languages are part of the runtime every Page tree is built with: the file's two Reply Forms
 * hand them to their language picker (THREADS.md section 9).
 */
const SITE = { key: "site", availableLocales: [{ code: "de", label: "Deutsch" }, { code: "en", label: "English" }] };

async function loadTree(flags: number, preferredLocale: string | null = null, site = SITE) {
  return ROUTE.loadTree({
    page: PAGE,
    runtime: { site, locale: { current: "en" }, viewer: { ...viewer(flags), preferredLocale } },
  } as never);
}

/** Staff's customer file (phis-server `GET /api/site/members/{userId}/file`). */
describe("the customer file page", () => {
  it("is the Internal Module's, in the Internal Area only, its entry offered to accounting", () => {
    expect([ROUTE.area, ROUTE.path]).toEqual(["intra", "/customer-file"]);
    expect(ROUTE.navigation?.[0]?.item.accessPolicy).toEqual(PHI_INTRA_CUSTOMER_FILE_ACCESS);
    expect(PHI_INTRA_CUSTOMER_FILE_ACCESS.allowedRoleFlags & PhiBaseRole.Supporter).toBe(0);
    expect(PHI_THREADS_RUNTIME_MODULE_ROUTES.some((route) => route.path === "/customer-file")).toBe(false);
  });

  it("picks the member with Core's member picker and hands the choice to the lists and the file", async () => {
    const tree = await loadTree(PhiBaseRole.Accountant);
    expect(checkPhiPresetTreeContract(tree, { page: PAGE, forms: PHI_INTRA_RUNTIME_MODULE_FORMS })).toEqual([]);
    const provider = PHI_THREADS_RUNTIME_DATA_PROVIDER_DESCRIPTORS
      .find((entry) => entry.key === PHI_CUSTOMER_FILE_DATA_PROVIDER_KEYS.table)!;
    if (provider.kind !== "table") throw new Error("The customer file Provider is a Table Provider.");
    const entitlementsProvider = PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS
      .find((entry) => entry.key === PHI_INTRA_ENTITLEMENTS_DATA_PROVIDER_KEY)!;
    if (entitlementsProvider.kind !== "table") throw new Error("The entitlements Provider is a Table Provider.");
    // The footer rule is the Tables': the addresses tiles are no Table and are not judged by it.
    expect(checkPhiPresetTables(tree, { dataProviders: [provider, entitlementsProvider] })).toEqual([]);
    const tables = tree.contentWidgets.filter((widget) => widget.widgetType.endsWith("/table"));
    for (const table of tables) {
      const parsed = PHI_TABLE_WIDGET_DEFINITION.parseConfig(table.config as Record<string, unknown>);
      const resource = [...provider.resources, ...entitlementsProvider.resources]
        .find((entry) => entry.resourceKey === parsed.source!.resourceKey)!;
      expect(validatePhiTableWidgetBinding(parsed, resource)).toEqual([]);
    }
    const [person, threads, entitlements] = tables;
    const addresses = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/collection-view"))!;
    expect(addresses.config.source).toMatchObject({
      providerKey: PHI_CUSTOMER_FILE_DATA_PROVIDER_KEYS.addresses,
      resourceKey: "addresses",
    });
    // Read-only: the resource offers the tiles no action, and the placement names none.
    const addressesProvider = PHI_THREADS_RUNTIME_DATA_PROVIDER_DESCRIPTORS
      .find((entry) => entry.key === PHI_CUSTOMER_FILE_DATA_PROVIDER_KEYS.addresses)!;
    expect(addressesProvider.kind === "collection" ? "actions" in addressesProvider.resources[0]! : null).toBe(false);
    expect(addressesProvider.kind === "collection" ? addressesProvider.resources[0]!.itemRendererKey : null).toBe(PHI_SITE_ADDRESS_ITEM_RENDERER_KEY);
    // The member select stands first, alone in a Flex of its own: the input of everything below it.
    const picker = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/select-box"))!;
    const row = tree.layoutNodes.find((node) => node.id === picker.parentLayoutNodeId)!;
    expect([row.widgetType.split("/").pop(), row.parentLayoutNodeId, row.slotIndex]).toEqual(["flex", PHI_BASE_PAGE_LAYOUT_NODE_ID, 0]);
    expect(tree.contentWidgets.filter((widget) => widget.parentLayoutNodeId === PHI_BASE_PAGE_LAYOUT_NODE_ID)
      .map((widget) => widget.slotIndex)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(picker.config).toMatchObject({
      label: "Member",
      allowClear: true,
      optionsProvider: { providerKey: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.siteMembers, loadMode: "server", search: { enabled: true } },
    });
    // Three characters before it asks, the member picker's own number (owner, 2026-11-26).
    expect((picker.config.optionsProvider as { search: { minChars: number } }).search.minChars).toBe(PHI_SITE_MEMBER_SEARCH_MIN_CHARS);
    expect(PHI_SITE_MEMBER_SEARCH_MIN_CHARS).toBe(3);
    expect(picker.config.controlSize).toBeUndefined();
    // Room to type: a width of its own, in pixels, since the Flex slot is as wide as what it holds.
    expect(picker.config.size).toEqual({ width: { compact: 300, medium: 377, wide: 466 } });
    const controller = createPhiThreadsControllerAddress();
    expect((picker.config.signalRoutes as { emits: { capabilityId: string; channel: string; valueType: string; receiver: string }[] }).emits
      .map((entry) => [entry.capabilityId, entry.channel, entry.valueType, entry.receiver])).toEqual([["change", "member", "string", controller]]);
    // The member search exists once: the person Table filters nothing of its own and sends nothing.
    expect((person!.config.features as { filters?: unknown }).filters).toBeUndefined();
    expect((person!.config.signalRoutes as { emits?: unknown }).emits).toBeUndefined();
    // Two readers: the file, which the Controller opens for the member, and the conversation chosen below it.
    const readers = tree.contentWidgets.filter((widget) => widget.widgetType.endsWith("/thread-conversation"));
    expect(readers.map((widget) => widget.config.title ?? null)).toEqual(["File", null]);
    const controllerEmits = (tree.controllerSettings![0]!.config!.signalRoutes as { emits: { capabilityId: string; receiver: string }[] }).emits;
    expect(controllerEmits.filter((entry) => entry.capabilityId.startsWith("file")).map((entry) => entry.receiver))
      .toEqual([`cms:${readers[0]!.id}`, `cms:${readers[0]!.id}`]);
    // The member reaches the three Tables from the Controller, as the filters they listen for.
    expect(controllerEmits.filter((entry) => entry.capabilityId === "memberFiltersChange").map((entry) => entry.receiver))
      .toEqual([`cms:${person!.id}`, `cms:${threads!.id}`, `cms:${entitlements!.id}`]);
    for (const table of [person!, threads!, entitlements!]) {
      expect((table.config.signalRoutes as { listens: { capabilityId: string; channel: string }[] }).listens
        .filter((entry) => entry.channel === "filters").map((entry) => entry.capabilityId)).toEqual(["filtersChange"]);
    }
    // The member reaches the addresses tiles from the Controller, as binding params they listen for.
    const memberParams = controllerEmits.filter((entry) => entry.capabilityId === "memberParamsChange");
    expect(memberParams.map((entry) => entry.receiver)).toEqual([`cms:${addresses.id}`]);
    expect((addresses.config.signalRoutes as { listens: { capabilityId: string; channel: string }[] }).listens
      .map((entry) => [entry.capabilityId, entry.channel])).toEqual([["bindingParamsChange", "bindingParams"]]);
    // Each Reply reaches its own dialog's Form and the Controller, which so knows where the message landed.
    for (const reader of readers) {
      const replies = (reader.config.signalRoutes as { emits: { capabilityId: string; receiver: string }[] }).emits
        .filter((entry) => entry.capabilityId === "reply").map((entry) => entry.receiver);
      expect(replies).toHaveLength(3);
      expect(replies).toContain(controller);
    }
    // Core's Reply Form twice: the note's, where every message is internal, and the reply's, which offers it.
    // Both offer the Site's languages and open on the page's, the writer having set none.
    const forms = tree.contentWidgets.filter((widget) => widget.widgetType.endsWith("/form"))
      .filter((widget) => widget.config.formId !== PHI_INTRA_FORM_IDS.entitlementDelivery);
    expect(forms.map((form) => form.config.formConfig)).toEqual([
      { availableLocales: SITE.availableLocales, initialValues: { sourceLang: "en" } },
      { availableLocales: SITE.availableLocales, initialValues: { internalAllowed: true, sourceLang: "en" } },
    ]);
    expect(tree.overlays).toHaveLength(3);
    expect(tree.controllerSettings?.length).toBe(1);
  });

  it("lists the member's entitlements for Admin and Accountant, and sets a delivery in a dialog of its Form", async () => {
    const tree = await loadTree(PhiBaseRole.Accountant);
    const table = tree.contentWidgets.find((widget) => (widget.config.source as { providerKey?: string } | undefined)?.providerKey === PHI_INTRA_ENTITLEMENTS_DATA_PROVIDER_KEY)!;
    const config = table.config as { features: { actions: { row: { key: string; execution: string }[] } } };
    expect(config.features.actions.row.map((action) => [action.key, action.execution])).toEqual([["setDelivery", "signal"]]);
    const delivery = tree.overlays.find((overlay) => (overlay.config as { openActionKey?: string }).openActionKey === "setDelivery");
    expect(delivery).toBeDefined();
    const form = tree.contentWidgets.find((widget) => widget.config.formId === PHI_INTRA_FORM_IDS.entitlementDelivery)!;
    expect(form.config).toMatchObject({ source: { resourceKey: "delivery" }, openActionKey: "setDelivery", submit: "external" });
    // A Maintainer holds `accounting` but not Core's `billing` guard: no Entitlements, no dialog.
    const maintainer = await loadTree(PhiBaseRole.Maintainer);
    expect(maintainer.contentWidgets.some((widget) => widget.id === table.id || widget.id === form.id)).toBe(false);
    expect(maintainer.overlays).toHaveLength(2);
  });

  it("reads a member's entitlements by cursor, and opens the delivery Form on one of them without its link", async () => {
    const entry = {
      entryId: 7,
      product: { id: "@phis/shop:pro", title: "PhiVision Pro" },
      source: "@phis/shop",
      reference: "2611-ABC",
      standing: "valid",
      flags: 0,
      startsAt: "2026-11-01T00:00:00.000Z",
      endsAt: null,
      until: null,
      subscription: null,
      quantity: 1,
      replaces: null,
      deliveries: [
        {
          product: { id: "@phis/shop:pro", title: "PhiVision Pro" },
          delivery: { state: "delivered", link: { page: "module:x", label: "Show licence" }, reportedAt: "2026-11-02T00:00:00.000Z", reporter: { source: "@phis/licenses", userId: null, name: null } },
        },
        { product: { id: "@phis/shop:pack", title: null }, delivery: null },
      ],
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-02T00:00:00.000Z",
    };
    // Nobody chosen: nothing is asked.
    const fetch = vi.fn(async () => new Response(JSON.stringify({ entitlements: [entry], cursor: "c2" }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    const query = (filters: Record<string, unknown>) => PHI_INTRA_ENTITLEMENTS_TABLE_PROVIDER_REGISTRATION.query({
      resourceKey: "entitlements",
      query: { pageSize: 25, cursor: "c1", filters },
      params: { deliveryStateTexts: { delivered: "Geliefert" }, deliveryText: "%1: %2", notReportedText: "Nicht gemeldet" },
      locale: "en",
      timeZone: "UTC",
    } as never);
    expect(await query({ userId: null })).toEqual({ rows: [], nextCursor: null });
    expect(fetch).not.toHaveBeenCalled();
    const result = await query({ userId: 12 });
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe("/api/site/accounting/entitlements?userId=12&limit=25&cursor=c1");
    expect(result.nextCursor).toBe("c2");
    expect(result.rows[0]).toMatchObject({ entryId: 7, productTitle: "PhiVision Pro", deliveries: ["PhiVision Pro: Geliefert", "@phis/shop:pack: Nicht gemeldet"] });
    // The Form's choices are the products this entry delivers; the record starts on the first and its state.
    expect(readPhiIntraEntitlementProductOptions(7)).toEqual([
      { value: "@phis/shop:pro", label: "PhiVision Pro" },
      { value: "@phis/shop:pack", label: "@phis/shop:pack" },
    ]);
    const record = toPhiIntraEntitlementDeliveryRecord(entry as never);
    expect(record).toMatchObject({ entryId: 7, entry: "PhiVision Pro · 2611-ABC", product: "@phis/shop:pro", state: "delivered" });
    expect(record.current).toBe("PhiVision Pro: delivered · Show licence\n@phis/shop:pack: Not reported");
    // No link in the record: the Form sends one only where somebody sets it.
    expect("link" in record).toBe(false);
    vi.unstubAllGlobals();
  });

  it("opens both Reply Forms' language on the writer's own, and on \"Other language\" where the Site offers neither", async () => {
    const initialValues = async (preferredLocale: string | null, site = SITE) =>
      (await loadTree(PhiBaseRole.Accountant, preferredLocale, site)).contentWidgets
        .filter((widget) => widget.widgetType.endsWith("/form") && widget.config.formId !== PHI_INTRA_FORM_IDS.entitlementDelivery)
        .map((form) => (form.config.formConfig as { initialValues: unknown }).initialValues);
    expect(await initialValues("de")).toEqual([{ sourceLang: "de" }, { internalAllowed: true, sourceLang: "de" }]);
    // A German-only Site read in English by a French writer: no language at all, so the picker opens on
    // its empty option and the Form submits none.
    const germanOnly = { ...SITE, availableLocales: [{ code: "de", label: "Deutsch" }] };
    expect(await initialValues("fr", germanOnly)).toEqual([{}, { internalAllowed: true }]);
  });

  it("reads nothing for a viewer without accounting, a Supporter and plain Staff included", async () => {
    for (const flags of [0, PhiBaseRole.Supporter, PhiBaseRole.Staff]) {
      const tree = await loadTree(flags);
      expect(tree.contentWidgets.map((widget) => widget.widgetType.split("/").pop())).toEqual(["simple-text"]);
      expect(tree.controllerSettings).toBeUndefined();
    }
  });

  it("places the addresses for every viewer it is for, and the entitlements for Admin and Accountant", async () => {
    for (const [flags, resources] of [
      [PhiBaseRole.Accountant, ["person", "addresses", "threads", "entitlements"]],
      [PhiBaseRole.Maintainer, ["person", "addresses", "threads"]],
    ] as const) {
      const tree = await loadTree(flags);
      expect(tree.contentWidgets.filter((widget) => /\/(table|collection-view)$/u.test(widget.widgetType))
        .map((widget) => (widget.config.source as { resourceKey: string }).resourceKey))
        .toEqual(resources);
    }
  });

  it("reads Core's answer: the person, and the conversations without the file", () => {
    expect(buildPhiCustomerFilePath(5, new URLSearchParams({ page: "1", pageSize: "25" }))).toBe("/api/site/members/5/file?page=1&pageSize=25");
    expect(toPhiCustomerFilePersonRow({ userId: 5, displayName: "Ada", name: { firstName: "Ada", lastName: "Lovelace", companyName: null }, phone: { phone: "1", mobile: null } }))
      .toEqual({ userId: 5, displayName: "Ada", customerNumber: "", fullName: "Ada Lovelace", companyName: "", email: "", phone: "1", mobile: "" });
    // Core's customer number, for every reader of the file.
    expect(toPhiCustomerFilePersonRow({ userId: 5, displayName: "Ada", customerNumber: "PHI-0000005" }).customerNumber).toBe("PHI-0000005");
    const answer = { fileThreadId: 9, threads: [{ id: 3, kind: PhisThreadKind.Support, status: PhisThreadStatus.Open, readerFlags: PhisThreadReaderFlag.Unread }] };
    expect(toPhiCustomerFileThreadRows(answer).map((row) => [(row as { id?: unknown }).id, row.kind, row.state]))
      .toEqual([[3, String(PhisThreadKind.Support), "unread"]]);
    // A row of the file the list carries is left out: the file has its own panel.
    const listed = { ...answer, threads: [{ id: 9, kind: PhisThreadKind.File, status: PhisThreadStatus.Open }, ...answer.threads] };
    expect(toPhiCustomerFileThreadRows(listed).map((row) => (row as { id?: unknown }).id)).toEqual([3]);
  });
});
