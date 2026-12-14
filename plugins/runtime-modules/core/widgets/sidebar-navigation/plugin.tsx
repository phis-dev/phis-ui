import type { PhiCmsServerWidgetPlugin } from "../../../../../types";
import { resolvePhiBrandWidgetHome } from "../brand/home";
import { translatePhiBrandLogoAlt } from "../brand/logo-alt";
import {
  PhiSidebarNavigationWidget,
  PhiSidebarNavigationWidgetPreview,
} from "./server";
import {
  PHI_SIDEBAR_NAVIGATION_WIDGET_DEFINITION,
  PHI_SIDEBAR_NAVIGATION_WIDGET_PLUGIN_TYPE,
  type PhiCmsSidebarNavigationWidgetConfig,
} from "./config";

/*
 * What the Brand needs from the Server, read only where the Widget shows it: the address it leads to and
 * the Logo's description in the page's language -- the Brand Widget's own answers (`brand/home.ts`,
 * `brand/logo-alt.ts`), so the two never lead or read differently.
 */
async function resolveBrand(
  widget: Parameters<typeof translatePhiBrandLogoAlt>[1],
  runtime: Parameters<typeof resolvePhiBrandWidgetHome>[0],
  config: PhiCmsSidebarNavigationWidgetConfig,
  links: Parameters<typeof resolvePhiBrandWidgetHome>[1],
) {
  if (config.brand === undefined || config.brand === "none") {
    return {};
  }
  return {
    brandHome: resolvePhiBrandWidgetHome(runtime, links),
    logoAlt: await translatePhiBrandLogoAlt(runtime, widget),
  };
}

export const PHI_SIDEBAR_NAVIGATION_WIDGET_PLUGIN: PhiCmsServerWidgetPlugin<PhiCmsSidebarNavigationWidgetConfig> = {
  ...PHI_SIDEBAR_NAVIGATION_WIDGET_DEFINITION,
  render: async ({ widget, runtime, config, links }) => (
    <PhiSidebarNavigationWidget
      key={`widget-${widget.id}`}
      runtime={runtime}
      navKey={config.navKey ?? `${runtime.area}:sidebar`}
      config={config}
      {...(await resolveBrand(widget, runtime, config, links))}
    />
  ),
  renderPreview: async ({ widget, runtime, config, links }) => (
    <PhiSidebarNavigationWidgetPreview
      runtime={runtime}
      navKey={config.navKey ?? `${runtime.area}:sidebar`}
      config={config}
      {...(await resolveBrand(widget, runtime, config, links))}
    />
  ),
};

export { PHI_SIDEBAR_NAVIGATION_WIDGET_PLUGIN_TYPE };
