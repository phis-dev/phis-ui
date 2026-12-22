import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import type { PhiWidgetFontFamilyKey, PhiWidgetFontSizeKey } from "../../../../../types/site-theme";
import {
  readRenderableBlockConfig,
  readString,
  type PhiCmsWidgetConfigBase,
} from "../../../../../components/widgets/config/parser-primitives";
import { readPhiWidgetFontFamily } from "../../../../../components/widgets/helpers/font-family";
import { readPhiWidgetFontSize } from "../../../../../components/widgets/helpers/font-size";
import { PHI_NAVIGATION_SURFACE_FIELD } from "../../../../../components/widgets/config/navigation-surface-field";

export type PhiCmsSidebarNavigationWidgetConfig = PhiCmsWidgetConfigBase & {
  navKey?: string;
  fontFamily?: PhiWidgetFontFamilyKey;
  fontSize?: PhiWidgetFontSizeKey;
};

function parsePhiCmsSidebarNavigationWidgetConfig(
  config: Record<string, unknown>,
): PhiCmsSidebarNavigationWidgetConfig {
  return {
    ...readRenderableBlockConfig(config),
    navKey: readString(config.navKey),
    fontFamily: readPhiWidgetFontFamily(config.fontFamily),
    fontSize: readPhiWidgetFontSize(config.fontSize),
  };
}

export const PHI_SIDEBAR_NAVIGATION_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("sidebar-navigation"),
  typeKey: "sidebar-navigation",
  title: "Sidebar Navigation",
  description: "Vertical site navigation menu.",
  category: "navigation",
  iconFamily: "navigation",
  slotSizePolicy: "fill-inline",
  /*
   * The Area's own navigation, and therefore the Area's shell.
   *
   * It names a whole navigation surface and stands still while a person walks through the Pages under
   * it. A Page-owned Region is built again for every Page, so the same menu would rebuild itself on
   * each step -- visibly, under the hand that just used it. SETTINGS.md section 3 says the same thing
   * about the Settings container for the same reason; this is where a Builder is told.
   */
  requiredRegionOwnership: "shell",
  fields: [PHI_NAVIGATION_SURFACE_FIELD],
  parseConfig: parsePhiCmsSidebarNavigationWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiCmsSidebarNavigationWidgetConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "title"
  | "description"
  | "category"
  | "iconFamily"

  | "slotSizePolicy"
  | "requiredRegionOwnership"
  | "fields"
  | "parseConfig"
>;

export const PHI_SIDEBAR_NAVIGATION_WIDGET_PLUGIN_TYPE = PhiCmsWidgetType.SidebarNavigation;
