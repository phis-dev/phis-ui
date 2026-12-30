import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { createPhiAdminRuntimeModuleCatalog } from "./area-catalogs/admin";
import { compilePhiCmsActiveRouteTable, resolvePhiCmsDescriptorCatalog, resolvePhiCmsRoutePreset } from "./descriptor-compiler";
import { PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./admin/data-providers";
import { PHI_ADMIN_CREDENTIALS_PAGE_PRESET_KEY, PHI_ADMIN_RUNTIME_MODULE_ID } from "./admin/ids";
import { PHI_ADMIN_RUNTIME_MODULE_ROUTES } from "./admin/presets";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { createPhiCredentialsTableProviderClient, toPhiCredentialRow } from "../../components/secrets/credentials-page/table-client";
import { usePhiTableProvider, type PhiTableProviderRegistration } from "../../components/widgets/client/shared/phi-table-provider";
import { isPhiWithdrawLabelConfirmed } from "../../components/secrets/credentials-page/widget-client";
import { checkPhiPresetTreeContract } from "../../helpers/preset-tree-contract-check";
import { checkPhiPresetTables } from "../../helpers/preset-table-check";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PhiCmsWidgetType } from "../../constants/cms-widget-types";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import type { PhiCmsPageNode } from "../../types/cms";

const PAGE = {
  id: 42, siteId: 1, areaMask: 8, path: "/settings/credentials", pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published, flags: 0, visibilityMask: 8, accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null, descriptionMsgId: null, heroRootLayoutNodeId: null, headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null, footerTopRootLayoutNodeId: null, drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null, layoutConfig: {},
} satisfies PhiCmsPageNode;

const admin = {
  access: "authenticated" as const,
  roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags: PhiBaseRole.Admin }],
  groupClaims: [],
};

async function loadTree() {
  const route = PHI_ADMIN_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === PHI_ADMIN_CREDENTIALS_PAGE_PRESET_KEY);
  return route!.loadTree({ page: PAGE, runtime: { locale: { current: "en" }, viewer: admin } } as never);
}

const instance = {
  id: "0b9f2c3e-0000-4000-8000-000000000001", kind: "smtp.relay", label: "Relay", ownerAddonId: "@phis/x",
  version: 2, state: "active" as const, publicFields: { username: "mailer" }, createdAt: "2026-12-01T00:00:00Z",
  rotatedAt: null, withdrawnAt: null, lastReadAt: null, boundLabel: null, grantedTo: ["@phis/y"],
};

describe("the Credentials admin page", () => {
  it("is an Admin Settings page of the Admin base Module", () => {
    const entries = createPhiAdminRuntimeModuleCatalog();
    const table = compilePhiCmsActiveRouteTable({
      catalog: resolvePhiCmsDescriptorCatalog(entries),
      area: "admin",
      activeModuleIds: new Set<PhiRuntimeModuleId>([...entries.keys()]),
    });
    const route = resolvePhiCmsRoutePreset(table, "/phis/ui/settings/credentials");
    expect(route?.descriptor.presetKey).toBe(PHI_ADMIN_CREDENTIALS_PAGE_PRESET_KEY);
    expect(route?.descriptor.ownerModuleId).toBe(PHI_ADMIN_RUNTIME_MODULE_ID);
    expect(route?.descriptor.navigation?.[0]?.anchor).toBe("settings");
  });

  it("holds to the preset tree contract and binds its Table to the Provider's resource", async () => {
    const tree = await loadTree();
    expect(checkPhiPresetTreeContract(tree, { page: PAGE, forms: [] })).toEqual([]);
    expect(checkPhiPresetTables(tree, { dataProviders: PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
    expect(tree.contentWidgets.some((widget) => widget.widgetType === PhiCmsWidgetType.SecretInstanceActions)).toBe(true);
  });

  it("confirms delete, disables it for a bound row, and leaves the other actions to the dialogs", async () => {
    const tree = await loadTree();
    const table = tree.contentWidgets.find((widget) => widget.widgetType === PhiCmsWidgetType.Table)!;
    const actions = (table.config as { features: { actions: { row: { key: string; execution: string; confirm?: unknown; disabledWhen?: { valuePath: string } }[] } } }).features.actions.row;
    expect(actions.find((a) => a.key === "delete")).toMatchObject({ execution: "provider", disabledWhen: { valuePath: "deleteDisabled" } });
    expect(actions.find((a) => a.key === "delete")?.confirm).toBeDefined();
    expect(actions.filter((a) => a.execution === "signal").map((a) => a.key).sort()).toEqual(["replace", "share", "withdraw"]);
  });
});

describe("a credential row", () => {
  it("carries metadata and Public fields only, and disables delete while bound", () => {
    const row = toPhiCredentialRow({ ...instance, boundLabel: "Mail" }, undefined);
    expect(row).toMatchObject({ status: "active", deleteDisabled: true, publicFields: "username: mailer", sharedWith: ["@phis/y"], rotatedAt: "2026-12-01T00:00:00Z" });
    expect(toPhiCredentialRow(instance, undefined)).toMatchObject({ status: "unused", deleteDisabled: false });
    expect(toPhiCredentialRow({ ...instance, state: "withdrawn", publicFields: {} }, undefined)).toMatchObject({ status: "withdrawn", replaceDisabled: true });
  });
});

describe("a refused delete", () => {
  async function refusedDelete(status: number, code: string) {
    const answer = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });
    vi.stubGlobal("document", { cookie: "phis_csrf=token" });
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => init?.method === "DELETE"
      ? answer({ code }, status)
      : answer({ instances: [{ ...instance, boundLabel: "Mail" }] }, 200)));
    const descriptor = PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS
      .find((entry) => "resources" in entry && entry.resources.some((resource) => resource.resourceKey === "instances"))!;
    const Client = createPhiCredentialsTableProviderClient(descriptor.key, (descriptor as unknown as { resources: never }).resources);
    let provider: PhiTableProviderRegistration | null = null;
    function Probe() {
      provider = usePhiTableProvider({ providerKey: descriptor.key, resourceKey: "instances" }).provider;
      return null;
    }
    renderToString(createElement(Client, null, createElement(Probe)));
    const result = await provider!.mutate!({
      resourceKey: "instances",
      kind: "action",
      actionKey: "delete",
      rowIdentity: instance.id,
      query: {},
      params: { deleteBoundText: "Belegt von %1." },
      signal: new AbortController().signal,
    });
    vi.unstubAllGlobals();
    return result;
  }

  it("names what uses a credential bound meanwhile, in the Page's words, and reads the list again", async () => {
    expect(await refusedDelete(409, "conflict"))
      .toEqual({ status: "accepted", invalidation: "view", message: "Belegt von Mail." });
  });

  it("reads the list again for a credential that is gone", async () => {
    expect(await refusedDelete(404, "not_found"))
      .toMatchObject({ status: "accepted", invalidation: "view", message: expect.any(String) });
  });

  it("stays a refusal where the row is as it was", async () => {
    expect(await refusedDelete(403, "forbidden")).toMatchObject({ status: "rejected", errorCode: "forbidden" });
  });
});

describe("the typed confirmation of a withdraw", () => {
  it("is the label, nothing else", () => {
    expect(isPhiWithdrawLabelConfirmed(" Relay ", "Relay")).toBe(true);
    expect(isPhiWithdrawLabelConfirmed("relay", "Relay")).toBe(false);
  });
});
