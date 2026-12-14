import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { createPhiConfigReader } from "../../../../../components/widgets/config/strict-config-reader";

/**
 * How the title is shown.
 *
 * `heading` looks like the Page's heading: the largest step of the heading scale, wrapping, centred.
 * `label` is the title as a caption in a bar -- the Shell's header -- where that size would break the
 * bar's line. Neither is a heading: the page frame draws the page's one `h1` from the same title (CMS.md,
 * "The page's heading"), and this Widget only shows it, hidden from a screen reader.
 */
export const PHI_PAGE_TITLE_WIDGET_DISPLAYS = ["heading", "label"] as const;
export type PhiPageTitleWidgetDisplay = (typeof PHI_PAGE_TITLE_WIDGET_DISPLAYS)[number];

export type PhiPageTitleWidgetConfig = {
  display: PhiPageTitleWidgetDisplay;
};

function parsePhiPageTitleWidgetConfig(config: Record<string, unknown>): PhiPageTitleWidgetConfig {
  const reader = createPhiConfigReader(config);
  return { display: reader.oneOf("display", PHI_PAGE_TITLE_WIDGET_DISPLAYS) ?? "heading" };
}

export const PHI_PAGE_TITLE_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("page-title"),
  typeKey: "page-title",
  slotSizePolicy: "intrinsic",
  title: "Page title",
  category: "content",
  description: "Shows the current localized page title. Display only: the page's heading (h1) is drawn by the page itself.",
  iconFamily: "basic",
  fields: [
    {
      key: "display",
      type: "choice",
      label: "Shows as",
      options: [
        { value: "heading", label: "Page heading" },
        { value: "label", label: "Caption" },
      ],
    },
  ],
  defaultConfig: { display: "heading" },
  parseConfig: parsePhiPageTitleWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiPageTitleWidgetConfig>,
  | "kind" | "pluginKey" | "typeKey" | "slotSizePolicy" | "title" | "description" | "category" | "iconFamily"
  | "fields" | "defaultConfig" | "parseConfig"
>;
