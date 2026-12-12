import {
  buildPhiCmsWidgetNamespacedTypeKey,
  resolvePhiCmsWidgetPluginKey,
} from "../../../../../constants/cms-widget-types";
import { PHI_SIGNAL_VALUE_SCHEMAS, readPhiSignalRouteSet, type PhiSignalRouteSet } from "../../../../../types/signals";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { readRenderableBlockConfig, type PhiCmsWidgetConfigBase } from "../../../../../widget-config";

/**
 * The dialogs of the Credentials page: create and replace (`PhiSecretInstanceDialog`), withdraw with its
 * confirmation, and the grants list. It draws nothing until the Table's row or toolbar action tells it
 * which, and tells the Table to read again when something changed.
 *
 * A Widget because what opens is a Core-owned control that posts from the browser to Core (the values
 * never go through a Form handler, a signal or a store), and because a withdraw while an Add-on uses the
 * credential is confirmed by typing its label, which no Table confirmation can ask.
 */
const TYPE_KEY = "secret-instance-actions";
const PLUGIN_KEY = resolvePhiCmsWidgetPluginKey(TYPE_KEY);
export const PHI_SECRET_INSTANCE_ACTIONS_WIDGET_TYPE = buildPhiCmsWidgetNamespacedTypeKey(PLUGIN_KEY, TYPE_KEY);

export type PhiSecretInstanceActionsWidgetConfig = PhiCmsWidgetConfigBase & {
  signalRoutes?: PhiSignalRouteSet | null;
};

function parseConfig(config: Record<string, unknown>): PhiSecretInstanceActionsWidgetConfig {
  return { ...readRenderableBlockConfig(config), signalRoutes: readPhiSignalRouteSet(config.signalRoutes) };
}

export const PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: PLUGIN_KEY,
  typeKey: TYPE_KEY,
  slotSizePolicy: "fill-inline",
  title: "Credential dialogs",
  category: "configuration",
  description: "The dialogs a Credentials table opens: create, replace, withdraw and share.",
  iconFamily: "admin",
  fields: [],
  defaultConfig: {},
  parseConfig,
  runtimeSignals: {
    emits: [
      // So the Table reads again once a credential changed.
      { id: "changed", action: "activate", valueType: "none" },
    ],
    listens: [
      { id: "tableAction", channel: "action", action: "activate", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction },
    ],
  },
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiSecretInstanceActionsWidgetConfig>,
  | "kind" | "pluginKey" | "typeKey" | "slotSizePolicy" | "title" | "description"
  | "category" | "iconFamily" | "fields" | "defaultConfig" | "parseConfig" | "runtimeSignals"
>;
