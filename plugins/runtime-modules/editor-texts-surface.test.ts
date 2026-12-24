import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));
/* The words are the Label Set's; what this test reads is the wiring. */
vi.mock("./editor/trees/editor-texts-label-set", () => ({
  getPhiEditorTextsPageLabels: async () => ({
    widgetLabel: "texts",
    columns: {},
    states: {},
    filters: {},
    areas: {},
    actions: {},
    submit: {},
    publish: {},
    sendBack: {},
    withdrawSubmission: {},
    takeOffLive: {},
    empty: {},
    form: {},
  }),
}));

import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { createPhiEditorRuntimeModuleCatalog } from "./area-catalogs/editor";
import { compilePhiCmsActiveRouteTable, resolvePhiCmsDescriptorCatalog, resolvePhiCmsRoutePreset } from "./descriptor-compiler";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import { PhiCmsPageType, PhiCmsStatus } from "../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../types/access";
import type { PhiCmsPageNode } from "../../types/cms";
import type { PhiTableActionDefinition } from "../../types/table-widget";
import {
  PHI_EDITOR_PAGE_TEXTS_WIDGET_TYPE_KEY,
  PHI_EDITOR_PAGES_PAGE_PRESET_KEY,
  PHI_EDITOR_PAGES_PATH,
  PHI_EDITOR_TEXTS_PAGE_PRESET_KEY,
} from "./editor/ids";
import { PHI_EDITOR_RUNTIME_MODULE_ROUTES } from "./editor/presets";

const PAGE = {
  id: 23, siteId: 3, areaMask: 16, path: "/texts", pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published, flags: 0, visibilityMask: 16, accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null, descriptionMsgId: null, heroRootLayoutNodeId: null, headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null, footerTopRootLayoutNodeId: null, drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null, layoutConfig: {},
} satisfies PhiCmsPageNode;

async function loadTree(presetKey: string, flags: number) {
  const route = PHI_EDITOR_RUNTIME_MODULE_ROUTES.find((entry) => entry.presetKey === presetKey)!;
  return route.loadTree({
    page: PAGE,
    runtime: {
      locale: { current: "en" },
      viewer: { access: "authenticated", roleClaims: [{ providerId: PHI_CORE_ROLE_PROVIDER_ID, flags }], groupClaims: [] },
    },
  } as never);
}

/** The Author's two Pages in the editor Area (phis-server CONTENT.md). */
describe("the Texts and Pages workspaces", () => {
  it("are Pages of the editor Area with sidebar entries", () => {
    const entries = createPhiEditorRuntimeModuleCatalog();
    const table = compilePhiCmsActiveRouteTable({
      catalog: resolvePhiCmsDescriptorCatalog(entries),
      area: "editor",
      activeModuleIds: new Set<PhiRuntimeModuleId>([...entries.keys()]),
    });
    expect(resolvePhiCmsRoutePreset(table, "/phis/ui/texts")?.descriptor.presetKey).toBe(PHI_EDITOR_TEXTS_PAGE_PRESET_KEY);
    const pages = resolvePhiCmsRoutePreset(table, "/phis/ui/pages")?.descriptor;
    expect(pages?.presetKey).toBe(PHI_EDITOR_PAGES_PAGE_PRESET_KEY);
    expect(`/editor/phis/ui/pages`).toBe(PHI_EDITOR_PAGES_PATH);
    expect(pages?.navigation?.[0]?.navKey).toBe("editor:sidebar");
  });

  it("offers a Publisher publish, send back and take off the live Site, and an Author submit and withdraw", async () => {
    const actions = async (flags: number) => {
      const tree = await loadTree(PHI_EDITOR_TEXTS_PAGE_PRESET_KEY, flags);
      const table = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/table"));
      const config = table?.config as { features: { actions: { row: { key: string }[] } } };
      return config.features.actions.row.map((action) => action.key);
    };
    expect(await actions(PhiBaseRole.Publisher)).toEqual(["edit", "publish", "sendBack", "takeOffLive", "open"]);
    expect(await actions(PhiBaseRole.Author)).toEqual(["edit", "submit", "withdrawSubmission", "open"]);
  });

  it("offers each act by what the row says, and asks first", async () => {
    const acts = async (flags: number) => {
      const tree = await loadTree(PHI_EDITOR_TEXTS_PAGE_PRESET_KEY, flags);
      const table = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/table"));
      const config = table?.config as { features: { actions: { row: PhiTableActionDefinition[] } } };
      return new Map(config.features.actions.row.map((action) => [action.key, action]));
    };
    const takeOffLive = (await acts(PhiBaseRole.Publisher)).get("takeOffLive");
    expect(takeOffLive?.disabledWhen).toEqual({ source: "row", valuePath: "canTakeOffLive", operator: "falsy" });
    expect(takeOffLive?.confirm).toBeDefined();
    const withdraw = (await acts(PhiBaseRole.Author)).get("withdrawSubmission");
    expect(withdraw?.disabledWhen).toEqual({ source: "row", valuePath: "canSendBack", operator: "falsy" });
    expect(withdraw?.confirm).toBeDefined();
  });

  it("reads the Table again after a save, the refused one too", async () => {
    const tree = await loadTree(PHI_EDITOR_TEXTS_PAGE_PRESET_KEY, PhiBaseRole.Author);
    const form = tree.contentWidgets.find((widget) => widget.widgetType.endsWith("/form"));
    const config = form?.config as { signalRoutes: { emits: { capabilityId: string; channel: string }[] } };
    expect(config.signalRoutes.emits.filter((route) => route.channel === "reload").map((route) => route.capabilityId))
      .toEqual(["submitSuccess", "submitError"]);
  });

  it("places the Pages workspace Widget", async () => {
    const tree = await loadTree(PHI_EDITOR_PAGES_PAGE_PRESET_KEY, PhiBaseRole.Author);
    expect(tree.contentWidgets.map((widget) => widget.widgetType))
      .toEqual([`@phis/ui/modules/editor/widgets/${PHI_EDITOR_PAGE_TEXTS_WIDGET_TYPE_KEY}`]);
  });
});
