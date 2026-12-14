import type { PhiCmsServerWidgetPlugin } from "../../../../../types";
import { resolvePhiBrandWordmarkText } from "../../../../../helpers/brand-wordmark";
import { resolvePhiBrandWidgetHome } from "./home";
import { translatePhiBrandLogoAlt } from "./logo-alt";
import { PhiBrandWidget } from "./server";
import {
  PHI_BRAND_WIDGET_DEFINITION,
  PHI_BRAND_WIDGET_PLUGIN_TYPE,
  type PhiCmsBrandWidgetConfig,
} from "./config";

export const PHI_BRAND_WIDGET_PLUGIN: PhiCmsServerWidgetPlugin<PhiCmsBrandWidgetConfig> = {
  ...PHI_BRAND_WIDGET_DEFINITION,
  render: async ({ widget, config, runtime, links }) => (
    <PhiBrandWidget
      key={`widget-${widget.id}`}
      fallbackTitle={resolvePhiBrandWordmarkText(runtime)}
      home={resolvePhiBrandWidgetHome(runtime, links)}
      logoAlt={await translatePhiBrandLogoAlt(runtime, widget)}
      mode={config.mode}
      fontFamily={config.fontFamily}
      fontSize={config.fontSize}
    />
  ),
  renderPreview: async ({ widget, config, runtime, links }) => (
    <PhiBrandWidget
      key={`widget-${widget.id}`}
      fallbackTitle={resolvePhiBrandWordmarkText(runtime)}
      home={resolvePhiBrandWidgetHome(runtime, links)}
      logoAlt={await translatePhiBrandLogoAlt(runtime, widget)}
      mode={config.mode}
      fontFamily={config.fontFamily}
      fontSize={config.fontSize}
      interactive={false}
    />
  ),
};

export { PHI_BRAND_WIDGET_PLUGIN_TYPE };
