import type { PhiBlockRuntime } from "../../types";
import type { PhiCmsRegionConfig, PhiCmsRegionKey } from "../../types/cms-presets";
import type { PhiResolvedLinkTargets } from "../../types/references";
import { readPhiCmsRegionCollapseBarBrand, readPhiCmsRegionCollapseBarBrandInset } from "../../helpers/region-collapse-bar-brand";
import { resolvePhiBrandWidgetHome } from "../../helpers/brand-widget-home";
import type { PhiSiderCollapseBarBrandData } from "./clients/sider-collapse-bar-brand";

export type PhiCmsSiderCollapseBarBrands = {
  /** The Brand of each Sider that shows one. */
  brands: Partial<Record<PhiCmsRegionKey, PhiSiderCollapseBarBrandData>>;
  /** What was wrong with a Sider's stored setting (`PhiConfigError`); that Region is said, not drawn. */
  failures: Partial<Record<PhiCmsRegionKey, unknown>>;
};

/*
 * What the Siders' collapse bars show of the Brand, for this render.
 *
 * Nothing is asked unless a Sider states a Brand. Then it is one more answer on top of what the render
 * already has: the Brand's link target is collected in the render's single batch of link targets
 * (`resolvePhiCmsTreeLinkTargets`), so `links` holds it, and the Logo's description is one translation,
 * read once for both Siders and imported lazily as the other `server-only` passes are.
 */
export async function resolvePhiCmsSiderCollapseBarBrands(
  regions: ReadonlyArray<{ regionKey: PhiCmsRegionKey; config: PhiCmsRegionConfig | null | undefined }>,
  runtime: Pick<PhiBlockRuntime, "site" | "locale">,
  links: PhiResolvedLinkTargets | null | undefined,
): Promise<PhiCmsSiderCollapseBarBrands> {
  const result: PhiCmsSiderCollapseBarBrands = { brands: {}, failures: {} };
  const modes: Array<[PhiCmsRegionKey, Exclude<ReturnType<typeof readPhiCmsRegionCollapseBarBrand>, "none">, PhiSiderCollapseBarBrandData["inset"]]> = [];
  for (const { regionKey, config } of regions) {
    try {
      const mode = readPhiCmsRegionCollapseBarBrand(regionKey, config);
      if (mode !== "none") modes.push([regionKey, mode, readPhiCmsRegionCollapseBarBrandInset(regionKey, config)]);
    } catch (error) {
      result.failures[regionKey] = error;
    }
  }
  if (modes.length === 0) return result;

  const { translatePhiBrandLogoAlt } = await import("../../server-helpers/brand-logo-alt");
  // A Region is no Widget and has no `NoTranslate` of its own: the Logo's description is translated.
  const logoAlt = await translatePhiBrandLogoAlt(runtime, { flags: 0 });
  const home = resolvePhiBrandWidgetHome(runtime, links);
  for (const [regionKey, mode, inset] of modes) {
    result.brands[regionKey] = { mode, inset, home, ...(logoAlt === undefined ? {} : { logoAlt }) };
  }
  return result;
}
