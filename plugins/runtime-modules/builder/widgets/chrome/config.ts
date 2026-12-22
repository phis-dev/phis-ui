import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { PHI_SIGNAL_VALUE_SCHEMAS, type PhiSignalRouteSet } from "../../../../../types/signals";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

export type PhiBuilderChromeWidgetConfig = {
  signalRoutes?: PhiSignalRouteSet;
};

function parseBuilderChromeWidgetConfig(config: Record<string, unknown>): PhiBuilderChromeWidgetConfig {
  return { signalRoutes: readPhiConfigSignalRoutes(config) ?? undefined };
}

/** A chrome Widget that only draws Builder state -- the Inspector's heading -- reads no config at all. */
export type PhiBuilderChromeStateWidgetConfig = Record<string, never>;

function parseBuilderChromeStateWidgetConfig(): PhiBuilderChromeStateWidgetConfig {
  return {};
}

type PhiBuilderChromeWidgetDefinition<TConfig = PhiBuilderChromeWidgetConfig> = Pick<
  PhiCmsWidgetPlugin<TConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "title"
  | "description"
  | "category"
  | "iconFamily"
  | "runtimeSignals"
  | "slotSizePolicy"
  | "fields"
  | "parseConfig"
>;

function createBuilderChromeWidgetDefinition<TConfig = PhiBuilderChromeWidgetConfig>(options: {
  typeKey: string;
  title: string;
  description: string;
  runtimeSignals?: PhiBuilderChromeWidgetDefinition<TConfig>["runtimeSignals"];
  slotSizePolicy: PhiBuilderChromeWidgetDefinition<TConfig>["slotSizePolicy"];
  parseConfig: PhiBuilderChromeWidgetDefinition<TConfig>["parseConfig"];
}): PhiBuilderChromeWidgetDefinition<TConfig> {
  return {
    kind: "widget",
    pluginKey: resolvePhiCmsWidgetPluginKey(options.typeKey),
    typeKey: options.typeKey,
    title: options.title,
    description: options.description,
    category: "workspace",
    iconFamily: "builder",
    runtimeSignals: options.runtimeSignals,
    slotSizePolicy: options.slotSizePolicy,
    fields: [],
    parseConfig: options.parseConfig,
  };
}

export const PHI_BUILDER_MODE_SWITCH_WIDGET_DEFINITION = createBuilderChromeWidgetDefinition({
  typeKey: "builder-mode-switch",
  slotSizePolicy: "intrinsic",
  title: "Builder Mode Switch",
  description: "Editor and preview switch for Builder workspaces.",
  /* The mode chosen, along the routes its tree writes: the Builder Controller enters the editor or the preview. */
  runtimeSignals: {
    emits: [{ id: "change", action: "change", valueType: "string" }],
  },
  parseConfig: parseBuilderChromeWidgetConfig,
});

export const PHI_BUILDER_INSPECTOR_HEADER_WIDGET_DEFINITION = createBuilderChromeWidgetDefinition<PhiBuilderChromeStateWidgetConfig>({
  typeKey: "builder-inspector-header",
  slotSizePolicy: "intrinsic",
  title: "Builder Inspector Header",
  description: "Dynamic node kind and type heading for Builder inspector overlays.",
  parseConfig: parseBuilderChromeStateWidgetConfig,
});

export type PhiBuilderInspectorSectionWidgetSpec = {
  typeKey: string;
  view: "region" | "layout" | "widget";
  section: string;
  title: string;
};

export const PHI_BUILDER_INSPECTOR_SECTION_WIDGET_SPECS = [
  { typeKey: "builder-region-geometry-inspector", view: "region", section: "geometry", title: "Region Geometry" },
  { typeKey: "builder-region-viewport-inspector", view: "region", section: "viewport", title: "Region Viewport" },
  { typeKey: "builder-region-visibility-inspector", view: "region", section: "visibility", title: "Region Visibility" },
  { typeKey: "builder-region-padding-inspector", view: "region", section: "padding", title: "Region Padding" },
  { typeKey: "builder-region-surface-inspector", view: "region", section: "surface", title: "Region Surface" },
  { typeKey: "builder-layout-settings-inspector", view: "layout", section: "settings", title: "Layout Settings" },
  { typeKey: "builder-layout-anchor-inspector", view: "layout", section: "anchor", title: "Layout Anchor" },
  { typeKey: "builder-layout-padding-inspector", view: "layout", section: "padding", title: "Layout Padding" },
  { typeKey: "builder-layout-viewport-inspector", view: "layout", section: "viewport", title: "Layout Viewport" },
  { typeKey: "builder-layout-surface-inspector", view: "layout", section: "surface", title: "Layout Surface" },
  { typeKey: "builder-layout-signals-inspector", view: "layout", section: "signals", title: "Layout Signals" },
  { typeKey: "builder-widget-settings-inspector", view: "widget", section: "settings", title: "Widget Settings" },
  { typeKey: "builder-widget-geometry-inspector", view: "widget", section: "geometry", title: "Widget Geometry" },
  { typeKey: "builder-widget-viewport-inspector", view: "widget", section: "viewport", title: "Widget Viewport" },
  { typeKey: "builder-widget-surface-inspector", view: "widget", section: "surface", title: "Widget Surface" },
  { typeKey: "builder-widget-signals-inspector", view: "widget", section: "signals", title: "Widget Signals" },
] as const satisfies readonly PhiBuilderInspectorSectionWidgetSpec[];

export const PHI_BUILDER_INSPECTOR_SECTION_WIDGET_DEFINITIONS =
  PHI_BUILDER_INSPECTOR_SECTION_WIDGET_SPECS.map((spec) => ({
    spec,
    definition: createBuilderChromeWidgetDefinition({
      typeKey: spec.typeKey,
      title: `${spec.title} Inspector`,
      description: `Builder Inspector section for ${spec.title.toLowerCase()} settings.`,
      slotSizePolicy: "fill-inline",
      runtimeSignals: {
        emits: [{
          id: "change",
          action: "change",
          valueType: "json",
          valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.builderInspector,
        }],
      },
      parseConfig: parseBuilderChromeWidgetConfig,
    }),
  }));
