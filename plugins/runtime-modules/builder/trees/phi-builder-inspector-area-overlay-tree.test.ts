import { describe, expect, it, vi } from "vitest";
import { PhiCmsPageType, PhiCmsStatus } from "../../../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../../types/access";
import type { PhiCmsPageNode } from "../../../../types/cms";
import { checkPhiPresetTreeContract } from "../../../../helpers/preset-tree-contract-check";
import { parsePhiCmsOverlayConfig } from "../../../../types/cms-overlay";
import { buildPhiBuilderInspectorAreaOverlayTree } from "./phi-builder-inspector-area-overlay-tree.server";
import { PHI_BUILDER_INSPECTOR_LAYOUT_IDS, PHI_BUILDER_INSPECTOR_OVERLAY_IDS, PHI_BUILDER_INSPECTOR_WIDGET_IDS } from "../inspector-overlay-addresses";

vi.mock("../../../../components/widgets/label-sets/runtime-options", () => ({ buildPhiWidgetLabelTranslatorOptions: () => ({}) }));
vi.mock("../../../../components/widgets/label-sets/effects", async () => ({ getPhiEffectsWidgetLabels: async () => (await import("../../../../components/widgets/label-types/effects")).PHI_EFFECTS_WIDGET_DEFAULT_LABELS }));
vi.mock("../../../../components/widgets/label-sets/inspector", async () => ({ getPhiInspectorWidgetLabels: async () => (await import("../../../../components/widgets/label-types/inspector")).PHI_INSPECTOR_WIDGET_DEFAULT_LABELS }));
vi.mock("../../../../components/widgets/label-sets/signals", async () => ({ getPhiSignalsWidgetLabels: async () => (await import("../../../../components/widgets/label-types/signals")).PHI_SIGNALS_WIDGET_DEFAULT_LABELS }));
const page: PhiCmsPageNode = {
  id: 1, siteId: 1, areaMask: 16, path: "/", pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published, flags: 0, visibilityMask: 16, accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null, descriptionMsgId: null, heroRootLayoutNodeId: null, headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null, footerTopRootLayoutNodeId: null, drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null, layoutConfig: {},
};

describe("Builder Effects canonical Header tabs", () => {
  it("keeps its existing IDs, Body Stack and eager Forms with one generated Header navigation", async () => {
    const tree = await buildPhiBuilderInspectorAreaOverlayTree({ page, runtime: {} as never });
    expect(checkPhiPresetTreeContract(tree)).toEqual([]);
    const overlay = tree.overlays.find((node) => node.id === PHI_BUILDER_INSPECTOR_OVERLAY_IDS.effectsEditor)!;
    const binding = parsePhiCmsOverlayConfig(overlay.config).headerTabs;
    expect(binding).toMatchObject({ tabsWidgetId: PHI_BUILDER_INSPECTOR_WIDGET_IDS.effectsTabs, stackLayoutNodeId: PHI_BUILDER_INSPECTOR_LAYOUT_IDS.effectsBody });
    const header = tree.layoutNodes.find((node) => node.id === overlay.headerLayoutNodeId)!;
    expect(header.id).toBe(PHI_BUILDER_INSPECTOR_LAYOUT_IDS.effectsHeader);
    expect(header.config).toEqual({ anchor: { horizontal: "center", vertical: "bottom" }, gap: 0, padding: 0 });
    const tabs = tree.contentWidgets.filter((node) => node.parentLayoutNodeId === header.id);
    expect(tabs).toHaveLength(1);
    expect(tabs[0]!.config).not.toHaveProperty("size");
    const body = tree.layoutNodes.find((node) => node.id === overlay.bodyLayoutNodeId)!;
    expect(body.config).toMatchObject({ mountPolicy: "eager", slotTransition: "fade-over", defaultActiveSlotKey: "slot_0" });
    expect(tree.contentWidgets.filter((node) => node.parentLayoutNodeId === body.id)).toHaveLength(3);
  });
});
