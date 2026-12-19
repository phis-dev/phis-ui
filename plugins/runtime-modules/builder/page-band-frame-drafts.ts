import {
  readPhiCmsRegionBandFrame,
  readPhiCmsRegionPageBandFrame,
  resolvePhiCmsPageBandFrame,
  type PhiCmsFramedPageBandKey,
  type PhiCmsPageBandFrameHostKey,
} from "../../../helpers/region-band-frame";
import type { PhiCmsPageBandFrame } from "../../../types/cms-presets";

/*
 * The frames of the Page bands as the Builder's canvases draw them (SHELL.md "The Shell's frame for a
 * Page band"), read from the drafts the author is editing.
 *
 * Read quietly: a frame the strict reader refuses is drawn as none here. The live render and the Preview
 * tab say it in the Region's place (`resolvePhiCmsRegionBandFrame`), and the Inspector shows the value
 * as unstated; a canvas that threw would take the whole workspace down over one wrong field.
 */

/** What the Shell's main band states for the Page band beside it, or null. */
export function readPhiBuilderShellPageBandFrame(
  hostKey: PhiCmsPageBandFrameHostKey,
  regionConfig: Record<string, unknown> | null | undefined,
): PhiCmsPageBandFrame | null {
  try {
    return readPhiCmsRegionPageBandFrame(hostKey, regionConfig) ?? null;
  } catch {
    return null;
  }
}

/** The frame a Page band is drawn with on the canvas: its own switch over what the Shell states. */
export function resolvePhiBuilderPageBandFrame(
  bandKey: PhiCmsFramedPageBandKey,
  regionConfig: Record<string, unknown> | null | undefined,
  shellFrame: PhiCmsPageBandFrame | null | undefined,
): PhiCmsPageBandFrame | null {
  try {
    return resolvePhiCmsPageBandFrame(shellFrame, readPhiCmsRegionBandFrame(bandKey, regionConfig));
  } catch {
    return null;
  }
}
