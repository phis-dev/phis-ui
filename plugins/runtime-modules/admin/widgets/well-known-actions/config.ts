import {
  buildPhiCmsWidgetNamespacedTypeKey,
  resolvePhiCmsWidgetPluginKey,
} from "../../../../../constants/cms-widget-types";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";
import { PHI_SIGNAL_VALUE_SCHEMAS, type PhiSignalRouteSet } from "../../../../../types/signals";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { readRenderableBlockConfig, type PhiCmsWidgetConfigBase } from "../../../../../widget-config";

/**
 * The upload dialog of the `Well-known files` page. A Widget because a Form has no field that reads a file
 * in the browser, and these files are sent as their bytes (base64) rather than into the Media library.
 */
const TYPE_KEY = "well-known-actions";
const PLUGIN_KEY = resolvePhiCmsWidgetPluginKey(TYPE_KEY);
export const PHI_WELL_KNOWN_ACTIONS_WIDGET_TYPE = buildPhiCmsWidgetNamespacedTypeKey(PLUGIN_KEY, TYPE_KEY);

export type PhiWellKnownActionsWidgetConfig = PhiCmsWidgetConfigBase & {
  signalRoutes?: PhiSignalRouteSet | null;
};

export const PHI_WELL_KNOWN_ACTIONS_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: PLUGIN_KEY,
  typeKey: TYPE_KEY,
  slotSizePolicy: "fill-inline",
  title: "Well-known file dialog",
  category: "configuration",
  description: "The dialog a Well-known files table opens to upload or replace a file.",
  iconFamily: "admin",
  fields: [],
  defaultConfig: {},
  parseConfig: (config: Record<string, unknown>): PhiWellKnownActionsWidgetConfig =>
    ({ ...readRenderableBlockConfig(config), signalRoutes: readPhiConfigSignalRoutes(config) }),
  runtimeSignals: {
    emits: [
      // So the Table reads again once a file was saved.
      { id: "changed", action: "activate", valueType: "none" },
    ],
    listens: [
      { id: "tableAction", channel: "action", action: "activate", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction },
    ],
  },
} as const satisfies Pick<
  PhiCmsWidgetPlugin<PhiWellKnownActionsWidgetConfig>,
  | "kind" | "pluginKey" | "typeKey" | "slotSizePolicy" | "title" | "description" | "category" | "iconFamily"
  | "fields" | "defaultConfig" | "parseConfig" | "runtimeSignals"
>;
