"use client";

import { PhiCmsWidgetType } from "../../../constants/cms-widget-types";
import type { PhiBrandWidgetHome } from "../../../helpers/brand-widget-home";
import { PhiRuntimeModuleRenderClientHost } from "../../runtime/runtime-module-render-client-manifest";
import { usePhiSiteWordmarkText } from "../../root/phi-root-live-theme-provider";
import { resolvePhiSpacingScaleValue, type PhiSpacingScaleKey } from "../../widgets/config/spacing-options";
import type { PhiCmsRegionCollapseBarBrand } from "../../../types/cms-presets";

/** How tall the Brand stands in the collapse bar, so the bar keeps the collapse button's height. */
const PHI_SIDER_COLLAPSE_BAR_BRAND_HEIGHT = 32;

/**
 * What the Server resolved for a Sider's Brand: the mode the Region stated, where the Brand leads and the
 * Logo's description in the reader's language -- the Brand Widget's own answers (`helpers/brand-widget-home.ts`,
 * `server-helpers/brand-logo-alt.ts`), so the two never lead or read differently.
 */
export type PhiSiderCollapseBarBrandData = {
  mode: Exclude<PhiCmsRegionCollapseBarBrand, "none">;
  /** The whole distance from the Sider's starting edge to the Brand (`PhiCmsRegionConfig.collapseBarBrandInset`). */
  inset: PhiSpacingScaleKey;
  home: PhiBrandWidgetHome;
  logoAlt?: string;
};

/**
 * The Site's Brand at the start of a Sider's collapse bar (the button stands at its end).
 *
 * The Region container draws it and passes it nothing but the resolved data; the Brand Widget draws and
 * links it (`PhiBrandWidgetClient`), found through the Render Client manifest because the Foundation does
 * not reference a Module. The container does not render it at all while the Sider is collapsed:
 * unmounted, not hidden, so it takes no room while the width runs and nothing of it can be focused.
 * `phi-sider-collapse-bar-start` is what `styles/shell.css` finds to keep the bar in a phone's drawer.
 */
export function PhiSiderCollapseBarBrand({
  brand,
  interactive,
}: {
  brand: PhiSiderCollapseBarBrandData;
  interactive: boolean;
}) {
  const wordmarkText = usePhiSiteWordmarkText();
  return (
    <div
      className="phi-sider-collapse-bar-start"
      style={{
        display: "flex",
        alignItems: "center",
        height: PHI_SIDER_COLLAPSE_BAR_BRAND_HEIGHT,
        maxHeight: PHI_SIDER_COLLAPSE_BAR_BRAND_HEIGHT,
        minWidth: 0,
        overflow: "hidden",
        marginInlineEnd: "auto",
        // The bar stands without padding of its own where the Brand is: the inset is the whole distance.
        paddingInlineStart: resolvePhiSpacingScaleValue(brand.inset),
      }}
    >
      <PhiRuntimeModuleRenderClientHost
        type={PhiCmsWidgetType.Brand}
        componentProps={{
          config: { mode: brand.mode },
          home: brand.home,
          fallbackTitle: wordmarkText || undefined,
          interactive,
          logoAlt: brand.logoAlt,
        }}
      />
    </div>
  );
}
