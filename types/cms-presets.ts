import type { CSSProperties } from "react";

import type { PhiCmsContentWidgetNode, PhiCmsLayoutNode } from "./cms";
import type { PhiCmsInstanceId } from "./cms-instance-id";
import type { PhiCmsContainerChromeConfig } from "./cms-container";
import type {
  PhiRenderableBlockEffects,
  PhiRenderableBlockResponsiveSize,
  PhiRenderableBlockSize,
  PhiRenderableBlockVisibility,
} from "./renderable-block";
import type { PhiCssLength } from "./length";
import type { PhiSpacingScaleKey } from "../components/widgets/config/spacing-options";
import type { PhiLinkTarget } from "./references";
import type { PhiSurface } from "./surface";

// The Area names are the contract's (`PHI_CMS_AREA_KEYS`); a copy here would be a seventh place to add one.
import type { PhiCmsAreaKey } from "@phis/contracts/cms";

export type { PhiCmsAreaKey };

export type PhiCmsRegionKey =
  | "header_top"
  | "header_main"
  | "header_bottom"
  | "sider_left"
  | "sider_right"
  | "hero"
  | "content"
  | "footer_top"
  | "footer_main"
  | "footer_bottom"
  | "drawer_left"
  | "drawer_right";

export type PhiCmsRegionSource = "preset" | "fallback" | "page_override";

export type PhiCmsLayerConfig = Record<string, unknown> & {
  zIndex?: number;
};

export type PhiCmsRegionConfig = Record<string, unknown> & PhiCmsContainerChromeConfig & {
  visibility?: PhiRenderableBlockVisibility;
  /**
   * The block runtime's live answer, merged in by the client renderer for the shell resolver; a stored
   * config never states it (BUILDER.md, renderable blocks).
   */
  enabled?: boolean;
  mode?: "light" | "dark";
  /**
   * The Region's behaviour as `PhiCmsFlags` bits: `Sticky`, `FullHeight`, `Collapsible`, and `Collapsed`
   * for the Builder preview. Read with `hasPhiFlag`; a Region stored on a Page has no row of its own, so
   * its behaviour lives here and not on a row's `flags`.
   */
  flags?: number;
  collapsedWidth?: CSSProperties["width"];
  collapseIcon?: string;
  size?: PhiRenderableBlockResponsiveSize;
  minSize?: PhiRenderableBlockResponsiveSize;
  maxSize?: PhiRenderableBlockResponsiveSize;
  collapsedSizeHint?: PhiRenderableBlockSize;
  opacity?: number;
  effects?: PhiRenderableBlockEffects;
  fontSize?: CSSProperties["fontSize"];
  lineHeight?: CSSProperties["lineHeight"];
  offsetTop?: PhiCssLength;
  /**
   * Where a sticky `header_bottom` counts its `offsetTop` from (SHELL.md "`header_bottom` and `header_main`"):
   * `window` from the top of the window (under `header_top`), so the band may slide over `header_main`;
   * `header` from the bottom of `header_main`. Absent reads as `window`. Only `header_bottom` reads it.
   */
  offsetFrom?: PhiCmsRegionOffsetFrom;
  /** The air below a `Sticky` `footer_bottom` when it sticks to the viewport's bottom; nobody else reads it. */
  offsetBottom?: PhiCssLength;
  zIndex?: number;
  /** Which of the Area's Pages show this Shell Region (`helpers/region-page-scope.ts`). */
  pageScope?: PhiCmsRegionPageScope;
  /** How `header_top` comes into view (`helpers/region-page-scope.ts`); every other Region ignores it. */
  reveal?: PhiCmsRegionReveal;
  /**
   * What a Sider's collapse bar shows of the Site's Brand at its start, the collapse button at its end
   * (`PHI_CMS_REGION_COLLAPSE_BAR_BRANDS`). Read on `sider_left` and `sider_right`, and only where the
   * Sider is `Collapsible`, which is what has a bar. Absent reads as `none`.
   */
  collapseBarBrand?: PhiCmsRegionCollapseBarBrand;
  /**
   * The whole distance from the Sider's starting edge to the Brand in its collapse bar, a step of the
   * spacing scale (`PHI_SPACING_SCALE_KEYS`). Read beside `collapseBarBrand`; absent reads as `base`.
   */
  collapseBarBrandInset?: PhiSpacingScaleKey;
  /**
   * How far the Page's `content` reaches up into its Hero, the Hero's picture running on under it (SHELL.md
   * "Content reaching into the Hero"). Read on `content` alone, and only where the Page has a Hero.
   */
  heroOverlap?: PhiCssLength;
  /**
   * The Shell's side of a Page band's frame (SHELL.md "The Shell's frame for a Page band"): the look the
   * Page-owned band beside this Region takes where the Page states none -- `header_bottom` under
   * `header_main`, `footer_top` above `footer_main`. Read on those two Regions alone
   * (`readPhiCmsRegionPageBandFrame`).
   */
  pageBandFrame?: PhiCmsPageBandFrame;
  /**
   * The Page's side: absent takes the Shell's frame, `"none"` takes none, a frame of its own replaces the
   * Shell's look and inherits the inset sides and the minimum height it does not state. Read on
   * `header_bottom` and `footer_top` alone (`readPhiCmsRegionBandFrame`).
   */
  bandFrame?: "none" | PhiCmsPageBandFrame;
};

/** The sides of a Page band's frame that stand off the band's edge, each a step of the spacing scale. */
export const PHI_CMS_PAGE_BAND_FRAME_INSET_SIDES = ["top", "inline", "bottom"] as const;
export type PhiCmsPageBandFrameInsetSide = (typeof PHI_CMS_PAGE_BAND_FRAME_INSET_SIDES)[number];

/**
 * A Page band's frame (SHELL.md "The Shell's frame for a Page band"): a Surface painted on the band's
 * content wrapper, standing off the band's edge by `inset` (padding on the Region root), at least
 * `minHeight` pixels tall unless the Page states a height of the band's own.
 */
export type PhiCmsPageBandFrame = {
  surface: PhiSurface;
  inset?: Partial<Record<PhiCmsPageBandFrameInsetSide, PhiSpacingScaleKey>>;
  minHeight?: number;
};

/**
 * Which Pages a Shell Region stands on (SHELL.md "Region visibility per Page").
 *
 * `all` is every Page of the Area, `root` the Area's own `/`. `include` and `exclude` name `entries`:
 *
 * - a Page, by its reference under `pageLinkTarget` -- never by its path, which an author may change at
 *   any time. The `*LinkTarget` key is what lets the reference index see it (REFERENCES.md). With
 *   `PhiCmsRegionPageScopeEntryFlag.Subtree` it stands for the Pages below it as well, which only a
 *   Module Page can have.
 * - a folder, by its path inside the Area. A folder is not a Page and has no identity of its own -- it is
 *   the shared start of its Pages' paths -- so the path is all there is to name it by, and it takes
 *   everything below it, including Pages added later.
 */
export const PHI_CMS_REGION_PAGE_SCOPE_MODES = ["all", "root", "include", "exclude"] as const;
export type PhiCmsRegionPageScopeMode = (typeof PHI_CMS_REGION_PAGE_SCOPE_MODES)[number];

export const PhiCmsRegionPageScopeEntryFlag = {
  Subtree: 1 << 0,
} as const;

export type PhiCmsRegionPageScopeEntry =
  | { pageLinkTarget: PhiLinkTarget; flags?: number }
  | { folder: string };

export type PhiCmsRegionPageScope = {
  mode: PhiCmsRegionPageScopeMode;
  entries?: PhiCmsRegionPageScopeEntry[];
};

/**
 * A Page scope as the browser asks it: every entry turned into an address inside the Area. The server
 * resolves the references for each render; the browser compares the visitor's path against the result.
 */
export type PhiCmsResolvedRegionPageScope =
  | { mode: "root" }
  | { mode: "include" | "exclude"; paths: string[]; prefixes: string[] };

/** Where a sticky `header_bottom` counts its `offsetTop` from: the window's top, or the bottom of `header_main`. */
export const PHI_CMS_REGION_OFFSET_FROM_MODES = ["window", "header"] as const;
export type PhiCmsRegionOffsetFrom = (typeof PHI_CMS_REGION_OFFSET_FROM_MODES)[number];

/**
 * How a Region comes into view: `always` stands where it is, `hover` stays out of sight until the pointer
 * reaches the top edge, `scroll-up` leaves while the visitor reads down and returns as soon as they
 * scroll back.
 */
export const PHI_CMS_REGION_REVEAL_MODES = ["always", "hover", "scroll-up"] as const;
export type PhiCmsRegionReveal = (typeof PHI_CMS_REGION_REVEAL_MODES)[number];

/**
 * What a Sider's collapse bar shows of the Site's Brand: the names are the Brand Widget's own modes, the
 * Logo, the Wordmark, or both set together; `none` shows nothing.
 */
export const PHI_CMS_REGION_COLLAPSE_BAR_BRANDS = ["none", "logo", "wordmark", "lockup"] as const;
export type PhiCmsRegionCollapseBarBrand = (typeof PHI_CMS_REGION_COLLAPSE_BAR_BRANDS)[number];

export type PhiCmsLayoutConfig = PhiCmsLayerConfig & {
  gap?: number | string;
  padding?: number | string;
  align?: CSSProperties["alignItems"];
  justify?: CSSProperties["justifyContent"];
  wrap?: boolean | CSSProperties["flexWrap"];
};

export type PhiCmsRegionSlotDefinition = {
  key: string;
  label?: string;
  multiple?: boolean;
  required?: boolean;
  maxItems?: number;
};

export type PhiCmsRegionSlotInjection = {
  regionKey: PhiCmsRegionKey;
  slotKey: string;
  layoutNodes: PhiCmsLayoutNode[];
  contentWidgets: PhiCmsContentWidgetNode[];
};

export type PhiCmsResolvedRegion = {
  key: PhiCmsRegionKey;
  status: number;
  flags: number;
  visibilityMask: number;
  sortOrder: number;
  config: PhiCmsRegionConfig;
  rootLayoutNodeId: PhiCmsInstanceId | null;
  rootLayoutNode?: PhiCmsLayoutNode | null;
  source: PhiCmsRegionSource;
  allowedPageSlotInjections: PhiCmsRegionSlotDefinition[];
};

export type PhiCmsAreaPreset = {
  area: PhiCmsAreaKey;
  label?: string;
  flags?: number;
  visibilityMask?: number;
  config?: Record<string, unknown>;
  regions: PhiCmsResolvedRegion[];
};
