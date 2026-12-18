import { createPhiConfigReader } from "../components/widgets/config/strict-config-reader";
import {
  PHI_CMS_REGION_OFFSET_FROM_MODES,
  type PhiCmsRegionConfig,
  type PhiCmsRegionKey,
  type PhiCmsRegionOffsetFrom,
} from "../types/cms-presets";

/** What a Region that states no `offsetFrom` reads as: counted from the top of the window. */
export const PHI_CMS_REGION_OFFSET_FROM_DEFAULT: PhiCmsRegionOffsetFrom = "window";

/*
 * Where a sticky `header_bottom` counts its `offsetTop` from (SHELL.md "`header_bottom` and `header_main`").
 *
 * The setting is the Region's own, stored as `config.offsetFrom`. It is a choice between two references, so
 * it is a text and not a flag bit. A value that is present and not one of the names is an error, not a
 * `window` band.
 */

/**
 * The reference the Region counts `offsetTop` from: `window` where it is not stated, or where the Region is
 * not `header_bottom` (no other Region reads the setting). Throws `PhiConfigError` for a stored value that is
 * not one of the modes.
 */
export function readPhiCmsRegionOffsetFrom(
  regionKey: PhiCmsRegionKey,
  config: PhiCmsRegionConfig | Record<string, unknown> | null | undefined,
): PhiCmsRegionOffsetFrom {
  if (regionKey !== "header_bottom") {
    return PHI_CMS_REGION_OFFSET_FROM_DEFAULT;
  }
  return createPhiConfigReader(config ?? {}).oneOf("offsetFrom", PHI_CMS_REGION_OFFSET_FROM_MODES)
    ?? PHI_CMS_REGION_OFFSET_FROM_DEFAULT;
}
