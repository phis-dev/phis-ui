import { isPhiRecord } from "../../../../../helpers/is-record";
import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsAssetInspectorWidgetConfig } from "../../../../../types/media";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { requirePhiAssetController } from "../../../../../components/media/asset-controller-requirement";
import { PHI_ASSET_RUNTIME_DATA_PROVIDER_KEYS } from "../../ids";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

function normalizePhiCmsAssetInspectorWidgetConfig(config: unknown): PhiCmsAssetInspectorWidgetConfig {
  const record = isPhiRecord(config)
    ? config as Record<string, unknown>
    : {};
  return {
    section: record.section === "technical" ? "technical" : "preview",
    signalRoutes: readPhiConfigSignalRoutes(record),
  };
}

function parsePhiCmsAssetInspectorWidgetConfig(
  config: Record<string, unknown>,
): PhiCmsAssetInspectorWidgetConfig {
  return normalizePhiCmsAssetInspectorWidgetConfig(config);
}

export const PHI_IMAGE_INSPECTOR_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("image-inspector"),
  typeKey: "image-inspector",
  // It draws the Asset the Controller was told is selected, so the Controller is where this is.
  requiredRuntimeControllers: requirePhiAssetController,
  title: "Asset Inspector",
  description: "Drawer inspector for the selected asset.",
  category: "media",
  iconFamily: "content",
  slotSizePolicy: "fill-inline",
  requiredDataProviders: [PHI_ASSET_RUNTIME_DATA_PROVIDER_KEYS.mediaCollection],
  runtimeSignals: {
    emits: [{
      id: "focalRectOpen",
      action: "open",
      valueType: "none",
    }],
    listens: [],
  },
  fields: [{ key: "section", type: "choice", label: "Section", options: [
    { value: "preview", label: "Preview" },
    { value: "technical", label: "Technical details" },
  ] }],
  defaultConfig: { section: "preview" },
  parseConfig: parsePhiCmsAssetInspectorWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiCmsAssetInspectorWidgetConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "requiredRuntimeControllers"
  | "title"
  | "description"
  | "category"
  | "iconFamily"
  | "slotSizePolicy"
  | "requiredDataProviders"
  | "runtimeSignals"
  | "fields"
  | "defaultConfig"
  | "parseConfig"
>;
