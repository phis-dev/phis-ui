import { createPhiConfigReader } from "../components/widgets/config/strict-config-reader";
import {
  PHI_CMS_REGION_COLLAPSE_BAR_BRANDS,
  type PhiCmsRegionCollapseBarBrand,
  type PhiCmsRegionConfig,
  type PhiCmsRegionKey,
} from "../types/cms-presets";
import { PHI_SPACING_SCALE_KEYS, type PhiSpacingScaleKey } from "../components/widgets/config/spacing-options";
import { PhiCmsFlags } from "../constants/phi-cms";
import { hasPhiFlag } from "./flags";

/*
 * What a Sider's collapse bar shows of the Site's Brand (SHELL.md "Brand in the Sider's collapse bar").
 *
 * The setting is the Region's own, stored beside its flags as `config.collapseBarBrand`. It is a choice
 * between three drawings and nothing, so it is a text and not a flag bit; a flag answers a question with
 * yes or no. A value that is present and not one of the names is an error, not a Sider without a Brand.
 */

/** The Siders have a collapse bar; no other Region has one to put a Brand in. */
export function phiCmsRegionHasCollapseBar(
  regionKey: PhiCmsRegionKey,
  config: PhiCmsRegionConfig | null | undefined,
): boolean {
  return (regionKey === "sider_left" || regionKey === "sider_right")
    && hasPhiFlag(config?.flags, PhiCmsFlags.Collapsible);
}

/**
 * The Brand the Region's collapse bar shows: `none` where it is not stated, or where the Region has no
 * bar. Throws `PhiConfigError` for a stored value that is not one of the modes.
 */
export function readPhiCmsRegionCollapseBarBrand(
  regionKey: PhiCmsRegionKey,
  config: PhiCmsRegionConfig | null | undefined,
): PhiCmsRegionCollapseBarBrand {
  if (regionKey !== "sider_left" && regionKey !== "sider_right") {
    return "none";
  }
  const mode = createPhiConfigReader(config ?? {}).oneOf("collapseBarBrand", PHI_CMS_REGION_COLLAPSE_BAR_BRANDS);
  return mode !== undefined && phiCmsRegionHasCollapseBar(regionKey, config) ? mode : "none";
}

/** The distance from a Sider's starting edge to its collapse bar Brand where the Region states none. */
export const PHI_CMS_REGION_COLLAPSE_BAR_BRAND_INSET_DEFAULT: PhiSpacingScaleKey = "base";

/**
 * The whole distance from the Sider's starting edge to the Brand in its collapse bar, as a step of the
 * spacing scale: `base` where it is not stated. Throws `PhiConfigError` for a stored value that is not a step.
 */
export function readPhiCmsRegionCollapseBarBrandInset(
  regionKey: PhiCmsRegionKey,
  config: PhiCmsRegionConfig | null | undefined,
): PhiSpacingScaleKey {
  if (regionKey !== "sider_left" && regionKey !== "sider_right") {
    return PHI_CMS_REGION_COLLAPSE_BAR_BRAND_INSET_DEFAULT;
  }
  return createPhiConfigReader(config ?? {}).oneOf("collapseBarBrandInset", PHI_SPACING_SCALE_KEYS)
    ?? PHI_CMS_REGION_COLLAPSE_BAR_BRAND_INSET_DEFAULT;
}
