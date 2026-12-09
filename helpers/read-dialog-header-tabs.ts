import { isPhiRecord } from "./is-record";
import { readPhiCmsInstanceId } from "../types/cms-instance-id";
import type { PhiDialogHeaderTabsBinding } from "../types/cms-overlay";

export function readPhiDialogHeaderTabsBinding(value: unknown): PhiDialogHeaderTabsBinding | null {
  if (value == null) return null;
  if (!isPhiRecord(value) || Object.keys(value).some((key) => !["tabsWidgetId", "stackLayoutNodeId", "label"].includes(key))) {
    throw new TypeError("Dialog headerTabs must contain only tabsWidgetId, stackLayoutNodeId and label.");
  }
  const tabsWidgetId = readPhiCmsInstanceId(value.tabsWidgetId);
  const stackLayoutNodeId = readPhiCmsInstanceId(value.stackLayoutNodeId);
  const label = typeof value.label === "string" ? value.label.trim() : "";
  if (!tabsWidgetId || !stackLayoutNodeId || !label) {
    throw new TypeError("Dialog headerTabs requires valid tabsWidgetId, stackLayoutNodeId and a navigation label.");
  }
  return { tabsWidgetId, stackLayoutNodeId, label };
}

