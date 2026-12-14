import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import type { PhiWidgetFontFamilyKey, PhiWidgetFontSizeKey } from "../../../../../types/site-theme";
import { PHI_AUTHORING_OPTION_PROVIDER_KEYS } from "../../../../../constants/authoring-option-provider-keys";
import { createPhiConfigReader } from "../../../../../components/widgets/config/strict-config-reader";
import {
  readRenderableBlockConfig,
  readString,
  type PhiCmsWidgetConfigBase,
} from "../../../../../components/widgets/config/parser-primitives";
import { readPhiWidgetFontFamily } from "../../../../../components/widgets/helpers/font-family";
import { readPhiWidgetFontSize } from "../../../../../components/widgets/helpers/font-size";

/**
 * What the Sider's top row shows of the Site's Brand, beside the collapse button. The names are the Brand
 * Widget's own modes: the Logo, the Wordmark, or both set together; `none` shows nothing.
 */
export const PHI_SIDEBAR_NAVIGATION_BRANDS = ["none", "logo", "wordmark", "lockup"] as const;
export type PhiSidebarNavigationBrand = (typeof PHI_SIDEBAR_NAVIGATION_BRANDS)[number];

const PHI_SIDEBAR_NAVIGATION_BRAND_OPTIONS = [
  { value: "none", label: "Nothing" },
  { value: "logo", label: "Logo only" },
  { value: "wordmark", label: "Wordmark only" },
  { value: "lockup", label: "Logo and wordmark" },
];

export type PhiCmsSidebarNavigationWidgetConfig = PhiCmsWidgetConfigBase & {
  navKey?: string;
  /** Absent reads as `none`: a Sider that never stated one looks as it always did. */
  brand?: PhiSidebarNavigationBrand;
  fontFamily?: PhiWidgetFontFamilyKey;
  fontSize?: PhiWidgetFontSizeKey;
};

function parsePhiCmsSidebarNavigationWidgetConfig(
  config: Record<string, unknown>,
): PhiCmsSidebarNavigationWidgetConfig {
  return {
    ...readRenderableBlockConfig(config),
    navKey: readString(config.navKey),
    brand: createPhiConfigReader(config).oneOf("brand", PHI_SIDEBAR_NAVIGATION_BRANDS) ?? "none",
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
  fields: [{
    key: "navKey",
    type: "choice",
    label: "Navigation",
    presentation: "select",
    optionsProvider: {
      providerKey: PHI_AUTHORING_OPTION_PROVIDER_KEYS.navigationSets,
      loadMode: "hybrid",
      search: { enabled: true, minChars: 1 },
      params: {
        value: "scopeKey",
      },
    },
    placeholder: "Select an Area navigation surface",
  }, {
    key: "brand",
    type: "choice",
    label: "Brand in the top row",
    options: PHI_SIDEBAR_NAVIGATION_BRAND_OPTIONS,
  }],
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
