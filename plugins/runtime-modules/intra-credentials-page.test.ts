import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));

import { createPhiIntraRuntimeModuleCatalog } from "./area-catalogs/intra";
import { compilePhiCmsActiveRouteTable, resolvePhiCmsDescriptorCatalog, resolvePhiCmsRoutePreset } from "./descriptor-compiler";
import { PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./intra/data-providers";
import { PHI_INTRA_CREDENTIALS_PAGE_PRESET_KEY, PHI_INTRA_RUNTIME_MODULE_ID } from "./intra/ids";
import { PHI_INTRA_RUNTIME_MODULE_ROUTES } from "./intra/presets";
import { checkPhiPresetTreeContract } from "../../helpers/preset-tree-contract-check";
import { checkPhiPresetTables } from "../../helpers/preset-table-check";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PhiCmsWidgetType } from "../../constants/cms-widget-types";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import type { PhiCmsPageNode } from "../../types/cms";

const PAGE = {
  id: 43, siteId: 1, areaMask: 64, path: "/settings/credentials", pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published, flags: 0, visibilityMask: 64, accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null, descriptionMsgId: null, heroRootLayoutNodeId: null, headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null, footerTopRootLayoutNodeId: null, drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null, layoutConfig: {},
} satisfies PhiCmsPageNode;

async function loadTree() {
  const route = PHI_INTRA_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === PHI_INTRA_CREDENTIALS_PAGE_PRESET_KEY);
  return route!.loadTree({ page: PAGE, runtime: { locale: { current: "en" }, viewer: { access: "authenticated", roleClaims: [], groupClaims: [] } } } as never);
}

describe("the Credentials intra page", () => {
  it("is an Intra Settings page of the Internal base Module", () => {
    const entries = createPhiIntraRuntimeModuleCatalog();
    const table = compilePhiCmsActiveRouteTable({
      catalog: resolvePhiCmsDescriptorCatalog(entries),
      area: "intra",
      activeModuleIds: new Set<PhiRuntimeModuleId>([...entries.keys()]),
    });
    const route = resolvePhiCmsRoutePreset(table, "/phis/ui/settings/credentials");
    expect(route?.descriptor.presetKey).toBe(PHI_INTRA_CREDENTIALS_PAGE_PRESET_KEY);
    expect(route?.descriptor.ownerModuleId).toBe(PHI_INTRA_RUNTIME_MODULE_ID);
    expect(route?.descriptor.navigation?.[0]?.anchor).toBe("settings");
  });

  it("holds to the preset tree contract and binds its Table to the Provider of its own Module", async () => {
    const tree = await loadTree();
    expect(checkPhiPresetTreeContract(tree, { page: PAGE, forms: [] })).toEqual([]);
    expect(checkPhiPresetTables(tree, { dataProviders: PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS })).toEqual([]);
    expect(tree.contentWidgets.some((widget) => widget.widgetType === PhiCmsWidgetType.IntraSecretInstanceActions)).toBe(true);
  });

  it("offers create, replace and withdraw, but neither delete nor share nor the Shared with column", async () => {
    const tree = await loadTree();
    const table = tree.contentWidgets.find((widget) => widget.widgetType === PhiCmsWidgetType.Table)!;
    const config = table.config as {
      presentation: { columns: { key: string }[] };
      features: { actions: { toolbar: { key: string }[]; row: { key: string }[] } };
    };
    expect(config.features.actions.row.map((a) => a.key).sort()).toEqual(["replace", "withdraw"]);
    expect(config.features.actions.toolbar.map((a) => a.key)).toEqual(["create"]);
    expect(config.presentation.columns.map((c) => c.key)).not.toContain("sharedWith");
  });
});
