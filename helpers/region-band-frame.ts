import { createPhiConfigReader, type PhiConfigReader } from "../components/widgets/config/strict-config-reader";
import { PHI_SPACING_SCALE_KEYS, resolvePhiSpacingScaleValue } from "../components/widgets/config/spacing-options";
import { PhiCmsRegionType } from "../constants/phi-cms";
import {
  PHI_CMS_PAGE_BAND_FRAME_INSET_SIDES,
  type PhiCmsPageBandFrame,
  type PhiCmsRegionConfig,
  type PhiCmsRegionKey,
} from "../types/cms-presets";
import { readPhiSurface } from "../types/surface";
import { isPhiRecord } from "./is-record";

/*
 * The frame a Page band stands in (SHELL.md "The Shell's frame for a Page band").
 *
 * Two settings, each a Region's own and each read strictly: the Shell states a default look on its main
 * band (`pageBandFrame` on `header_main` and `footer_main`), and the Page states on its band whether it
 * takes it (`bandFrame` absent), takes none (`"none"`), or has one of its own. Nothing is written
 * anywhere else: the frame a band is drawn with is resolved for each render.
 */

/** Which Shell band states the frame for which Page band: the one beside it in its family. */
export const PHI_CMS_PAGE_BAND_FRAME_HOSTS = {
  header_bottom: "header_main",
  footer_top: "footer_main",
} as const satisfies Partial<Record<PhiCmsRegionKey, PhiCmsRegionKey>>;

export type PhiCmsFramedPageBandKey = keyof typeof PHI_CMS_PAGE_BAND_FRAME_HOSTS;
export type PhiCmsPageBandFrameHostKey = (typeof PHI_CMS_PAGE_BAND_FRAME_HOSTS)[PhiCmsFramedPageBandKey];

const PHI_CMS_PAGE_BAND_FRAME_HOST_REGION_TYPES: Record<PhiCmsFramedPageBandKey, number> = {
  header_bottom: PhiCmsRegionType.HeaderMain,
  footer_top: PhiCmsRegionType.Footer,
};

/** Whether a Region is a Page band a frame can stand around: `header_bottom` or `footer_top`. */
export function phiCmsRegionTakesBandFrame(regionKey: string): regionKey is PhiCmsFramedPageBandKey {
  return regionKey === "header_bottom" || regionKey === "footer_top";
}

/** Whether a Region is the Shell band that states the frame for a Page band: `header_main` or `footer_main`. */
export function phiCmsRegionHostsPageBandFrame(regionKey: string): regionKey is PhiCmsPageBandFrameHostKey {
  return regionKey === "header_main" || regionKey === "footer_main";
}

function readPhiCmsPageBandFrameRecord(frame: PhiConfigReader): PhiCmsPageBandFrame {
  const surfaceRecord = frame.object("surface", (surface) => surface.record);
  if (surfaceRecord === undefined) {
    return frame.fail("surface", "a Surface");
  }
  const inset = frame.object("inset", (sides) => Object.fromEntries(
    PHI_CMS_PAGE_BAND_FRAME_INSET_SIDES.flatMap((side) => {
      const step = sides.oneOf(side, PHI_SPACING_SCALE_KEYS);
      return step === undefined ? [] : [[side, step]];
    }),
  ) as NonNullable<PhiCmsPageBandFrame["inset"]>);
  const minHeight = frame.number("minHeight");
  if (minHeight !== undefined && minHeight < 0) {
    frame.fail("minHeight", "a number of pixels no less than 0");
  }
  return {
    surface: readPhiSurface(surfaceRecord) ?? {},
    ...(inset && Object.keys(inset).length > 0 ? { inset } : {}),
    ...(minHeight ? { minHeight } : {}),
  };
}

function failMisplaced(reader: PhiConfigReader, key: string, owners: string): never {
  return reader.fail(key, `nothing: only ${owners} state it`);
}

/**
 * The frame a Shell states for the Page band beside one of its bands, or `undefined` where it states
 * none. Throws `PhiConfigError` for a value of the wrong shape, and for a Region other than `header_main`
 * and `footer_main` that states one: nobody would read it there.
 */
export function readPhiCmsRegionPageBandFrame(
  regionKey: PhiCmsRegionKey,
  config: PhiCmsRegionConfig | Record<string, unknown> | null | undefined,
): PhiCmsPageBandFrame | undefined {
  const reader = createPhiConfigReader(config ?? {});
  if (!phiCmsRegionHostsPageBandFrame(regionKey)) {
    return reader.has("pageBandFrame") ? failMisplaced(reader, "pageBandFrame", "header_main and footer_main") : undefined;
  }
  return reader.object("pageBandFrame", readPhiCmsPageBandFrameRecord);
}

/**
 * What a Page states about its band's frame: `undefined` where it states nothing (it takes the Shell's),
 * `"none"` where it takes none, or a frame of its own. Throws `PhiConfigError` for a value of the wrong
 * shape, and for a Region other than `header_bottom` and `footer_top` that states one.
 */
export function readPhiCmsRegionBandFrame(
  regionKey: PhiCmsRegionKey,
  config: PhiCmsRegionConfig | Record<string, unknown> | null | undefined,
): "none" | PhiCmsPageBandFrame | undefined {
  const reader = createPhiConfigReader(config ?? {});
  if (!phiCmsRegionTakesBandFrame(regionKey)) {
    return reader.has("bandFrame") ? failMisplaced(reader, "bandFrame", "header_bottom and footer_top") : undefined;
  }
  const value = reader.record.bandFrame;
  if (value === "none") {
    return "none";
  }
  if (reader.has("bandFrame") && !isPhiRecord(value)) {
    return reader.fail("bandFrame", "\"none\" or a frame");
  }
  return reader.object("bandFrame", readPhiCmsPageBandFrameRecord);
}

/**
 * The frame a Page band is drawn with, from the Shell's and the Page's statements (SHELL.md "The Shell's
 * frame for a Page band"):
 *
 * - the Page states nothing: the Shell's, or none where the Shell states none;
 * - the Page states `"none"`: none;
 * - the Page states its own: its Surface, and per side the inset it states, else the Shell's; its minimum
 *   height, else the Shell's. The alignment with the Header is the Shell's; the Page trades the look.
 */
export function resolvePhiCmsPageBandFrame(
  shell: PhiCmsPageBandFrame | null | undefined,
  page: "none" | PhiCmsPageBandFrame | null | undefined,
): PhiCmsPageBandFrame | null {
  if (page === "none") {
    return null;
  }
  if (page == null) {
    return shell ?? null;
  }
  const inset = { ...(shell?.inset ?? {}), ...(page.inset ?? {}) };
  const minHeight = page.minHeight ?? shell?.minHeight;
  return {
    surface: page.surface,
    ...(Object.keys(inset).length > 0 ? { inset } : {}),
    ...(minHeight ? { minHeight } : {}),
  };
}

/**
 * A frame's inset as one `padding` value -- top, sides, bottom -- each side a step of the spacing scale,
 * none where the frame states none. The live band and the Builder's drawings of it read the same value.
 */
export function resolvePhiCmsPageBandFrameInsetPadding(frame: Pick<PhiCmsPageBandFrame, "inset">): string {
  return [frame.inset?.top, frame.inset?.inline, frame.inset?.bottom]
    .map((step) => (step === undefined ? "0" : String(resolvePhiSpacingScaleValue(step))))
    .join(" ");
}

/** A Region of the Area's Shell as the resolution reads it: its type and its config. */
export type PhiCmsPageBandFrameShellRegion = {
  regionType: number;
  config: Record<string, unknown> | null | undefined;
};

/**
 * The frame one Region is drawn with, or null where it has none.
 *
 * `shellRegions` are the Regions of the Area's Shell around the Page, or `null` where the Shell is not
 * drawn -- the Area's root (SHELL.md "Where the Shell is not drawn") -- and then only a frame of the
 * Page's own stands. Every Region is read, so a frame stated on a Region that does not take one is an
 * error at that Region rather than a setting that silently does nothing.
 */
export function resolvePhiCmsRegionBandFrame(
  regionKey: PhiCmsRegionKey,
  config: PhiCmsRegionConfig | Record<string, unknown> | null | undefined,
  shellRegions: readonly PhiCmsPageBandFrameShellRegion[] | null | undefined,
): PhiCmsPageBandFrame | null {
  readPhiCmsRegionPageBandFrame(regionKey, config);
  const page = readPhiCmsRegionBandFrame(regionKey, config);
  if (!phiCmsRegionTakesBandFrame(regionKey)) {
    return null;
  }
  const hostRegionType = PHI_CMS_PAGE_BAND_FRAME_HOST_REGION_TYPES[regionKey];
  const host = shellRegions?.find((region) => region.regionType === hostRegionType) ?? null;
  const shell = host ? readPhiCmsRegionPageBandFrame(PHI_CMS_PAGE_BAND_FRAME_HOSTS[regionKey], host.config) : undefined;
  return resolvePhiCmsPageBandFrame(shell, page);
}
