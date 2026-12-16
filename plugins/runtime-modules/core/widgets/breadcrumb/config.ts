import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import type { PhiCmsWidgetConfigBase } from "../../../../../components/widgets/config/parser-primitives";
import { createPhiConfigReader } from "../../../../../components/widgets/config/strict-config-reader";
import { readPhiRuntimeDataProviderBinding, type PhiRuntimeDataProviderBinding } from "../../../../../types/runtime-data-provider";

/**
 * Where the trail after the root and the Area comes from: the Page's path (`page`, the default), or a
 * Module's `record` Provider bound as `trail`, which answers the steps (`provider`; `PhiBreadcrumbTrail`).
 */
export const PHI_BREADCRUMB_SOURCES = ["page", "provider"] as const;
export type PhiBreadcrumbSource = (typeof PHI_BREADCRUMB_SOURCES)[number];

export type PhiCmsBreadcrumbWidgetConfig = PhiCmsWidgetConfigBase & {
  source?: PhiBreadcrumbSource;
  /** With `source: "provider"`: the record Provider whose answer is the trail, and its parameters. */
  trail?: PhiRuntimeDataProviderBinding | null;
  rootLabel?: string;
  showArea?: boolean;
  showPath?: boolean;
  /** Off: the trail leaves out its last step, the Page or record itself. Default on. Structured data keeps it. */
  showCurrent?: boolean;
  pathLabel?: string;
  separator?: string;
  align?: "flex-start" | "center" | "flex-end";
  justify?: "flex-start" | "center" | "space-between" | "flex-end";
};

function parsePhiCmsBreadcrumbWidgetConfig(
  rawConfig: Record<string, unknown> | null | undefined,
): PhiCmsBreadcrumbWidgetConfig {
  const config = rawConfig ?? {};
  const reader = createPhiConfigReader(config);
  const source = reader.oneOf("source", PHI_BREADCRUMB_SOURCES) ?? "page";
  const trail = readPhiRuntimeDataProviderBinding(config.trail);
  if (config.trail != null && !trail) {
    reader.fail("trail", "a record binding", config.trail);
  }
  const showCurrent = reader.boolean("showCurrent") ?? true;
  return { ...(config as PhiCmsBreadcrumbWidgetConfig), source, trail, showCurrent };
}

export const PHI_BREADCRUMB_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("breadcrumb"),
  typeKey: "breadcrumb",
  slotSizePolicy: "intrinsic",
  title: "Breadcrumb",
  description: "Generic breadcrumb trail for page and header contexts: the Page's path, or the place a Module states for it.",
  category: "navigation",
  icon: "antd:dash-outlined",
  iconFamily: "navigation",
  fields: [
    {
      key: "source",
      type: "choice",
      label: "Trail",
      description: "The Page's path, or the steps a Module states for the Page -- a product under its categories.",
      options: [
        { value: "page", label: "The Page's path" },
        { value: "provider", label: "From a Provider" },
      ],
    },
    {
      key: "trail",
      type: "data-provider",
      providerKind: "record",
      label: "Trail Provider",
      description: "A record Provider that answers the steps of the trail, each its words and where it leads.",
      visibleWhen: { field: "source", equals: "provider" },
    },
    { key: "rootLabel", type: "string", label: "Root Label" },
    { key: "showArea", type: "boolean", label: "Show Area" },
    { key: "showPath", type: "boolean", label: "Show Path", visibleWhen: { field: "source", notEquals: "provider" } },
    { key: "pathLabel", type: "string", label: "Path Label", visibleWhen: { field: "source", notEquals: "provider" } },
    {
      key: "showCurrent",
      type: "boolean",
      label: "Show the current page",
      description: "Off: the trail ends at the step above; search engines still get the full trail.",
    },
    { key: "separator", type: "string", label: "Separator character" },
  ],
  parseConfig: parsePhiCmsBreadcrumbWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiCmsBreadcrumbWidgetConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "slotSizePolicy"
  | "title"
  | "description"
  | "category"
  | "icon"
  | "iconFamily"
  | "fields"
  | "parseConfig"
>;

export const PHI_BREADCRUMB_WIDGET_PLUGIN_TYPE = PhiCmsWidgetType.Breadcrumb;
