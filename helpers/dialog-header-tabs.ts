import type { PhiCmsContentWidgetNode, PhiCmsLayoutNode, PhiCmsOverlayNode } from "../types/cms";
import { PhiCmsLayoutType } from "../constants/cms-layout-type-keys";
import { PhiCmsWidgetType } from "../constants/cms-widget-types";
import { readPhiDialogHeaderTabsBinding } from "./read-dialog-header-tabs";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS, readPhiSignalRouteSet, type PhiSignalScope } from "../types/signals";

/** Shared by preset compilation and rendering, including stored Overlay trees. */
export function checkDialogHeaderTabs(
  tree: { layoutNodes: PhiCmsLayoutNode[]; contentWidgets: PhiCmsContentWidgetNode[] },
  overlay: PhiCmsOverlayNode,
  expectedScope?: PhiSignalScope,
): string[] {
  if (overlay.config.headerTabs == null) return [];
  let binding;
  try { binding = readPhiDialogHeaderTabsBinding(overlay.config.headerTabs); }
  catch (error) { return [error instanceof Error ? error.message : "Invalid dialog headerTabs."]; }
  if (!binding) return [];
  const findings: string[] = [];
  const header = tree.layoutNodes.find((node) => node.id === overlay.headerLayoutNodeId);
  const stack = tree.layoutNodes.find((node) => node.id === binding.stackLayoutNodeId);
  const tabs = tree.contentWidgets.find((node) => node.id === binding.tabsWidgetId);
  if (!header || header.widgetType !== PhiCmsLayoutType.Flex || header.parentLayoutNodeId != null) {
    findings.push("Dialog headerTabs requires a top-level Flex Header.");
  }
  if (header && (header.config.gap !== 0 || header.config.padding !== 0 || Object.keys(header.config).some((key) => key !== "gap" && key !== "padding"))) {
    findings.push("Dialog headerTabs requires the canonical Header config: gap 0, padding 0 and no authored layout overrides.");
  }
  if (!stack || stack.id !== overlay.bodyLayoutNodeId || stack.widgetType !== PhiCmsLayoutType.Stack || stack.parentLayoutNodeId != null || stack.config.slotDisplay === "stacked") {
    findings.push("Dialog headerTabs requires its bound Stack as the single-view Body root.");
  }
  if (!tabs || tabs.widgetType !== PhiCmsWidgetType.TabBar || tabs.parentLayoutNodeId !== header?.id) {
    findings.push("Dialog headerTabs requires its bound Tab-bar Widget directly in the Header.");
    return findings;
  }
  if (tree.contentWidgets.some((node) => node.parentLayoutNodeId === header?.id && node.id !== tabs.id) ||
      tree.layoutNodes.some((node) => node.parentLayoutNodeId === header?.id)) {
    findings.push("Dialog headerTabs Header contains content besides its Tab-bar Widget.");
  }
  if (tabs.label !== binding.label || tabs.config.valueMode !== "stack-slot-index" || tabs.config.placement !== "top" || tabs.config.optionsProvider != null ||
      (Array.isArray(tabs.config.options) && tabs.config.options.length > 0) || tabs.config.value != null) {
    findings.push("Dialog headerTabs must read captions and selection from its Stack and use its binding label.");
  }
  const routes = readPhiSignalRouteSet(tabs.config.signalRoutes);
  const address = createPhiSignalAddress("cms", binding.stackLayoutNodeId);
  const meta = routes?.emits?.find((route) => route.capabilityId === "stackMeta" && route.channel === "stackMeta" && route.action === "activate" && route.valueType === "none" && route.receiver === address);
  const change = routes?.emits?.find((route) => route.capabilityId === "activeSlotIndex" && route.channel === "activeSlotIndex" && route.action === "change" && route.valueType === "number" && route.receiver === address);
  const answer = routes?.listens?.find((route) => route.capabilityId === "stackMeta" && route.channel === "stackMeta" && route.action === "change" && route.valueType === "json" && route.valueSchema === PHI_SIGNAL_VALUE_SCHEMAS.stackMeta && route.receiver === "broadcast");
  if (!meta || !change || !answer || routes?.emits?.length !== 2 || routes?.listens?.length !== 1 ||
      meta.scope !== change.scope || meta.scope !== answer.scope || (expectedScope != null && meta.scope !== expectedScope)) {
    findings.push("Dialog headerTabs requires matching Stack metadata request/answer and selection routes.");
  }
  return findings;
}
