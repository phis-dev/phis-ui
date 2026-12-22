import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsAssetFocalRectWidgetConfig } from "../../../../../types/media";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { requirePhiAssetController } from "../../../../../components/media/asset-controller-requirement";
import {
  PHI_SIGNAL_VALUE_SCHEMAS,
} from "../../../../../types/signals";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

function parsePhiCmsAssetFocalRectWidgetConfig(
  config: Record<string, unknown>,
): PhiCmsAssetFocalRectWidgetConfig {
  return {
    signalRoutes: readPhiConfigSignalRoutes(config),
  };
}

export const PHI_ASSET_FOCAL_RECT_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("asset-focal-rect"),
  typeKey: "asset-focal-rect",
  // It edits the Asset the Controller was told is selected, so the Controller is where this is.
  requiredRuntimeControllers: requirePhiAssetController,
  title: "Asset Focal Rectangle",
  description: "Spatial editor for the selected Asset focal rectangle.",
  category: "media",
  iconFamily: "media",
  slotSizePolicy: "fill-inline",
  runtimeSignals: {
    emits: [
      {
        id: "focalRectChange",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formField,
      },
      { id: "close", action: "close", valueType: "none" },
    ],
    listens: [
      {
        id: "command",
        channel: "focalRectCommand",
        action: "activate",
        valueType: "string",
      },
    ],
  },
  fields: [],
  defaultConfig: {},
  parseConfig: parsePhiCmsAssetFocalRectWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiCmsAssetFocalRectWidgetConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "requiredRuntimeControllers"
  | "title"
  | "description"
  | "category"
  | "iconFamily"
  | "slotSizePolicy"
  | "runtimeSignals"
  | "fields"
  | "defaultConfig"
  | "parseConfig"
>;
