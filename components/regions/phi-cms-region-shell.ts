import { readPhiSurface, resolvePhiSurfaceToneClassName, type PhiSurfaceTone } from "../../types/surface";
import { composePhiModePaint, resolvePhiModeValue } from "../../helpers/mode-paint";
import type { CSSProperties } from "react";

import { PHI_THEME_BORDER_LINE, resolvePhiBorderWidgetStyle } from "../../helpers/border-widget-style";
import { hasPhiFlag } from "../../helpers/flags";
import { combinePhiBoxShadows } from "../../helpers/layout-style";
import {
  resolveRenderableBlockEffectsAttributes,
  resolveRenderableBlockEffectsStyle,
  type PhiRenderableBlockEffectsAttributes,
} from "../../helpers/renderable-block-effects";
import {
  resolvePhiShellRegionChrome,
  resolvePhiShellRegionGroundStyle,
  resolvePhiShellRegionTypography,
  resolvePhiShellRegionZIndex,
  resolvePhiShellSiderCollapsedWidth,
  resolvePhiShellSiderWidth,
  type PhiShellRegionChrome,
} from "../../helpers/shell-region-style";
import { PhiCmsFlags } from "../../constants/phi-cms";
import type {
  PhiBlockRuntime,
  PhiCmsRegionConfig,
  PhiCmsRegionKey,
  PhiRenderableBlock,
} from "../../types";
import { resolvePhiCmsBorderSource } from "../../types/cms-border-source";
import type { PhiSurface } from "../../types/surface";
import {
  resolvePhiSurfaceStyle,
  resolvePhiSurfaceToneGround,
  phiSurfaceTakesToneGround,
  type PhiSurfaceGround,
} from "../../helpers/surface-style";
import { resolvePhiRenderableBlockGeometry } from "../../types/renderable-block-geometry";
import { createPhiSignalAddress } from "../../types/signals";
import type { PhiCmsPageBandFrame, PhiCmsRegionReveal } from "../../types/cms-presets";
import { readPhiCmsRegionReveal } from "../../helpers/region-page-scope";
import { readPhiCmsRegionOffsetFrom } from "../../helpers/region-offset-from";
import { PHI_LAYOUT_SURFACE_RADIUS, resolvePhiPaddingStyle } from "../layouts/phi-layout-contract";
import { resolvePhiCmsPageBandFrameInsetPadding } from "../../helpers/region-band-frame";
import {
  PHI_SHELL_STICKY_BOTTOM_PROPERTY,
  PHI_SHELL_STICKY_TOP_PROPERTY,
  phiRegionUsesShellChromeOverlay,
} from "../root/phi-shell-chrome-overlay";
import {
  normalizePhiBackgroundWidgetConfig,
  phiBackgroundWidgetConfigPaintsGround,
  resolvePhiBackgroundGroundFilter,
  resolvePhiBackgroundMotion,
  resolvePhiBackgroundMotionHostStyle,
  resolvePhiBackgroundPane,
  resolvePhiBackgroundWidgetStyle,
  type PhiCmsBackgroundWidgetConfig,
} from "../widgets/config/background";
import { phiSlotContainerAttributes } from "../../helpers/block-geometry-profiles";

/**
 * The Region-shell resolver (LAYOUTING.md "Regions"): what a Shell Region's root element looks like, for
 * the static renderer and the client-enhanced one alike.
 *
 * Both renderers used to carry their own copy of this, and the copies drifted apart. The static one
 * ignored a stated width, gave every Region kind the full-height `calc`, let `min-height: 0` beat the
 * full-height minimum, and kept the light glass tint in dark mode; the client one let the flat radius
 * wipe a Border config's corners, and the two asked the Chrome Overlay rule different questions. What
 * is left in the renderers is what only one of them has -- the live runtime state, the collapsible
 * Sider, the background motion layer -- and nothing here knows about React beyond `CSSProperties`.
 *
 * The one thing that genuinely differs is how the ground is painted, and it is a parameter, `paint`:
 *
 * - `published` is for a renderer that does not know the colour mode. Both modes are published as the
 *   `--phi-region-*-light` and `--phi-region-*-dark` custom properties and `styles/shell.css` switches
 *   them on `data-phi-theme-mode`.
 * - `live` is for a renderer that reads the mode from the Theme provider and paints that mode inline.
 */

export type PhiCmsRegionShellTheme = NonNullable<NonNullable<PhiBlockRuntime["site"]["theme"]>["shell"]>;

type PhiShellRegionChromeTokens = NonNullable<
  NonNullable<Parameters<typeof resolvePhiShellRegionChrome>[2]>["tokens"]
>;

export type PhiCmsRegionShellPaint =
  | { kind: "published" }
  | { kind: "live"; mode: "light" | "dark"; tokens?: PhiShellRegionChromeTokens };

export type PhiCmsRegionShellFamily = "header" | "footer" | "sider" | "other";

type PhiCmsRegionShellModeStyle = CSSProperties & Record<`--phi-region-${string}`, string | number>;

export type PhiCmsRegionShellAttributes = PhiRenderableBlockEffectsAttributes & {
  "data-phi-region-key": PhiCmsRegionKey;
  "data-phi-region-type": number | undefined;
  "data-phi-shell-chrome": "true" | undefined;
  "data-phi-shell-own-ground": "band" | "box" | undefined;
  "data-phi-renderable-block": "true";
  "data-phi-signal-receiver": string;
  "data-phi-block-visibility": string;
  "data-phi-viewport-flags": number | undefined;
  "data-phi-block-enabled": "true" | "false";
  "data-phi-region-reveal": Exclude<PhiCmsRegionReveal, "always"> | undefined;
  "data-phi-sider-mobile": "drawer" | undefined;
  /** A Sider's name as a landmark (`landmarkLabel`); no other Region carries one. */
  "aria-label"?: string;
  className: string;
};

export type PhiCmsRegionShellInput = {
  regionKey: PhiCmsRegionKey;
  /**
   * The name a Sider's `<aside>` is announced by, in the reader's language. A page can have two Siders,
   * and a complementary landmark without a name is one a screen reader cannot tell from the other.
   */
  landmarkLabel?: string;
  /** The Region config as rendered: the stored one, or the client's merge of it with the live state. */
  config: PhiCmsRegionConfig;
  shellTheme?: PhiCmsRegionShellTheme;
  paint: PhiCmsRegionShellPaint;
  /**
   * Whether this renderer animates a moving Background itself. Only the client one does, with a layer of
   * its own; the host then keeps just the Background's Effect and isolates the layer beneath the
   * content.
   */
  animatesBackground?: boolean;
  previewMode?: boolean;
  regionType?: number;
  className?: string;
  style?: CSSProperties;
  /**
   * Whether the Layout at the top of this Region paints a ground of its own
   * (`phiCmsRegionRootLayoutPaintsGround`). Such a band brings its own chrome -- a floating Header bar is
   * the case it was made for -- so it neither paints the Theme's Chrome Overlay itself nor lets its
   * family's pane paint one behind it (SHELL.md "A band with a ground of its own").
   */
  rootPaintsGround?: boolean;
  /**
   * Whether the Layout at the top of this Region names a value per profile; the content wrapper is then
   * the `phi-slot` container its queries ask (design/RESPONSIVE_BLOCK_GEOMETRY.md).
   */
  rootQueriesRoom?: boolean;
  /**
   * The frame a Page band is drawn with, resolved from the Shell's and the Page's statements
   * (`resolvePhiCmsRegionBandFrame`), or null where it has none. Its Surface paints the content wrapper,
   * its inset is the root's padding, and the band then counts as one whose top Layout paints a ground
   * (SHELL.md "The Shell's frame for a Page band").
   */
  bandFrame?: PhiCmsPageBandFrame | null;
};

export type PhiCmsRegionShell = {
  family: PhiCmsRegionShellFamily;
  /**
   * The mode the Region's content is drawn in, when its Surface asks for another; the renderer puts
   * `PhiSurfaceTone` around the element, which carries the tone's class.
   */
  tone: PhiSurfaceTone | null;
  element: "header" | "footer" | "aside" | "div";
  visibility: NonNullable<PhiCmsRegionConfig["visibility"]>;
  enabled: boolean;
  /** How the Region comes into view; anything but `always` is the client renderer's to run. */
  reveal: PhiCmsRegionReveal;
  siderWidth: CSSProperties["width"];
  siderCollapsedWidth: CSSProperties["width"];
  /** The authored Background, or null where the stored one paints nothing. */
  backgroundConfig: PhiCmsBackgroundWidgetConfig | null;
  /** The Background moves and this renderer animates it; the renderer mounts the motion layer. */
  animatesBackground: boolean;
  /** A still paint that needs a layer of its own -- a softened picture; the renderer mounts it. */
  ground: PhiSurfaceGround | null;
  /** The configured line as one `border` value, for a separator that repeats the Region's own. */
  borderLine: string | undefined;
  effectsConfig: Partial<PhiRenderableBlock>;
  attributes: PhiCmsRegionShellAttributes;
  /** The root element's style, framed: the Region root carries no padding and no margin of its own. */
  style: CSSProperties;
  /** The content wrapper's style, which is where Region padding lives (LAYOUTING.md "Regions"). */
  contentStyle: CSSProperties;
  /** The content wrapper's attributes: the `phi-slot` container where the root Layout names a profile. */
  contentAttributes: ReturnType<typeof phiSlotContainerAttributes>;
  /** The content wrapper's class: its own, and a band frame's tone. */
  contentClassName: string;
  /**
   * A band frame's ground layer, where its paint needs one (a softened or moving picture); the renderer
   * puts it first inside the content wrapper.
   */
  frameGround: PhiSurfaceGround | null;
  /** A band frame's tone; the renderer puts `PhiSurfaceTone` around the content inside the wrapper. */
  frameTone: PhiSurfaceTone | null;
};


/*
 * The longhands every Region that paints the Shell Chrome Overlay (SHELL.md) carries, read from the
 * custom properties the Root Layout publishes. The colour is here as well as in `shell.css`'s marker
 * rule, because a live renderer paints its ground inline and an inline ground would otherwise sit over
 * it. The picture is anchored to the viewport so the Regions share one painting instead of each starting
 * it again: a gradient runs from the Header into the Sider, and a Pattern keeps its grid across the
 * seam.
 */
const PHI_CMS_REGION_SHELL_CHROME_OVERLAY_STYLE: CSSProperties = {
  backgroundColor: "var(--phi-region-chrome-color, transparent)",
  backgroundImage: "var(--phi-region-chrome-image, none)",
  backgroundSize: "var(--phi-region-chrome-size, auto)",
  backgroundPosition: "var(--phi-region-chrome-position, 0 0)",
  backgroundRepeat: "var(--phi-region-chrome-repeat, repeat)",
  backgroundAttachment: "var(--phi-region-chrome-attachment, fixed)",
  backdropFilter: "var(--phi-region-chrome-filter, none)",
  WebkitBackdropFilter: "var(--phi-region-chrome-filter, none)",
};

function normalizeCssLength(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? value : undefined;
}

function resolvePhiCmsRegionShellFamily(regionKey: PhiCmsRegionKey): PhiCmsRegionShellFamily {
  if (regionKey === "header_top" || regionKey === "header_main" || regionKey === "header_bottom") {
    return "header";
  }
  if (regionKey === "footer_top" || regionKey === "footer_main" || regionKey === "footer_bottom") {
    return "footer";
  }
  if (regionKey === "sider_left" || regionKey === "sider_right") {
    return "sider";
  }
  return "other";
}

/**
 * Whether a Region is a Sider that sticks under the Header, and so needs the Header's measured bottom.
 *
 * Two kinds of Sider stick, and only one of them under the Header. A `FullHeight` Sider is a column of the
 * Shell from the viewport's top to its bottom -- an Admin or Builder navigation beside the Header, not
 * below it -- and stands at its configured `offsetTop`. A `Sticky` Sider without it stands in the page
 * below the Header -- a contents beside a text -- and sticks under the line the Shell publishes as
 * `--phi-shell-sticky-top` (`usePhiShellStickyTop`), with its offset added. The Region renderer runs that
 * measurement for such a Sider, which is why this is asked before the Region renders.
 */
export function phiCmsRegionSiderSticks(
  regionKey: PhiCmsRegionKey,
  config: Pick<PhiCmsRegionConfig, "flags"> | null | undefined,
): boolean {
  return resolvePhiCmsRegionShellFamily(regionKey) === "sider"
    && hasPhiFlag(config?.flags, PhiCmsFlags.Sticky)
    && !hasPhiFlag(config?.flags, PhiCmsFlags.FullHeight);
}

/**
 * Whether a Region is the Footer band that sticks to the viewport's bottom.
 *
 * Only `footer_bottom`, the counterpart of `header_top`: the lowest band is the one that can stand at the
 * bottom edge while the page scrolls past it. A middle band that stuck would have the band below it either
 * cover it or stick with it, and neither is a Footer anybody asked for; `footer_top` and `footer_main`
 * scroll with the page and arrive above it at the end. It measures the room it holds
 * (`usePhiShellStickyBottom`), so a Sider stuck under the Header ends above it.
 */
export function phiCmsRegionFooterSticks(
  regionKey: PhiCmsRegionKey,
  config: Pick<PhiCmsRegionConfig, "flags"> | null | undefined,
): boolean {
  return regionKey === "footer_bottom" && hasPhiFlag(config?.flags, PhiCmsFlags.Sticky);
}

/**
 * Whether a Region is the Sider that opens as a drawer on a phone (SHELL.md "The Sider on a phone").
 *
 * `sider_left` alone: it is the Area's, where an Area's navigation stands, and the Shell's menu button sits
 * at the inline start of the Header beside it. `sider_right` belongs to the Page and keeps its column.
 */
function phiCmsRegionSiderOpensAsDrawer(
  regionKey: PhiCmsRegionKey,
  config: Pick<PhiCmsRegionConfig, "flags"> | null | undefined,
): boolean {
  return regionKey === "sider_left" && !hasPhiFlag(config?.flags, PhiCmsFlags.MobileColumn);
}

/** The line a stuck Sider stands at: under the Header as measured, plus its own offset. */
function resolvePhiCmsRegionSiderStuckTop(topCss: string) {
  return `calc(var(${PHI_SHELL_STICKY_TOP_PROPERTY}, 0px) + ${topCss})`;
}

/*
 * A Region's edge, from its Surface.
 *
 * `theme` is the separator: the Site's own line on the edge that faces the Page, which is why it depends on
 * the family -- a Header draws it below, a Footer above, a Sider on its inner side, any other Region all
 * round. `custom` draws the configured border, corners included, as it says. A Region states no corner of
 * its own otherwise: it spans its part of the frame and has no surface step to take. Nothing configured
 * draws nothing; separators are never implicit (LAYOUTING.md "Regions").
 */
function resolveRegionEdgeStyle(
  surface: PhiSurface | null | undefined,
  regionKey: PhiCmsRegionKey,
  family: PhiCmsRegionShellFamily,
): CSSProperties {
  const source = resolvePhiCmsBorderSource(surface?.borderSource, surface?.border);
  if (source === "custom") {
    return resolvePhiBorderWidgetStyle(surface?.border);
  }
  if (source === "none") {
    return {};
  }
  if (family === "header") return { borderBottom: PHI_THEME_BORDER_LINE };
  if (family === "footer") return { borderTop: PHI_THEME_BORDER_LINE };
  if (family === "sider") {
    return regionKey === "sider_left"
      ? { borderInlineEnd: PHI_THEME_BORDER_LINE }
      : { borderInlineStart: PHI_THEME_BORDER_LINE };
  }
  return { border: PHI_THEME_BORDER_LINE };
}

function resolveRegionBorderLine(surface: PhiSurface | null | undefined): string | undefined {
  const source = resolvePhiCmsBorderSource(surface?.borderSource, surface?.border);
  if (source === "theme") return PHI_THEME_BORDER_LINE;
  if (source === "custom") {
    const line = resolvePhiBorderWidgetStyle(surface?.border).border;
    return typeof line === "string" ? line : undefined;
  }
  return undefined;
}

/**
 * The Region's shell, or null where the Region renders nothing: hidden, or collapsed in a preview.
 * `header_bottom` is exempt from the preview collapse because the Page, not the Area, owns its content.
 */
/**
 * Whether a Region's top Layout paints a ground of its own: a tone, or a Background that paints something
 * in either mode. Only the top Layout counts -- a Card or a Button somewhere inside a Header is content,
 * not the band's chrome. "Paints" is `phiBackgroundWidgetConfigPaintsGround`'s answer, so the empty
 * Background record the Builder stores on every box it has opened is no ground.
 */
export function phiCmsRegionRootLayoutPaintsGround(rootConfig: unknown): boolean {
  const surface = readPhiSurface(
    rootConfig != null && typeof rootConfig === "object" ? (rootConfig as { surface?: unknown }).surface : null,
  );
  if (!surface) {
    return false;
  }
  return resolvePhiSurfaceToneClassName(surface.tone) != null
    || phiBackgroundWidgetConfigPaintsGround(surface.background ?? null)
    || phiBackgroundWidgetConfigPaintsGround(surface.backgroundDark ?? null);
}

export function resolvePhiCmsRegionShell({
  regionKey,
  landmarkLabel,
  config,
  shellTheme,
  paint,
  animatesBackground = false,
  previewMode = false,
  regionType,
  className,
  style,
  rootPaintsGround = false,
  rootQueriesRoom = false,
  bandFrame = null,
}: PhiCmsRegionShellInput): PhiCmsRegionShell | null {
  const visibility = config.visibility ?? "visible";
  const enabled = config.enabled ?? true;
  if (
    visibility === "hidden" ||
    (previewMode && regionKey !== "header_bottom" && hasPhiFlag(config.flags, PhiCmsFlags.Collapsed))
  ) {
    return null;
  }

  const family = resolvePhiCmsRegionShellFamily(regionKey);
  const isHeader = family === "header";
  const isSider = family === "sider";
  const geometry = resolvePhiRenderableBlockGeometry({ ...config, visibility });
  // A sider that states no width takes the Theme's; this Region's own answer, not the reader's.
  const siderWidth = geometry.inline.size?.css ?? resolvePhiShellSiderWidth(shellTheme);
  const siderCollapsedWidth =
    normalizeCssLength(config.collapsedWidth) ?? resolvePhiShellSiderCollapsedWidth(shellTheme);
  const top = normalizeCssLength(config.offsetTop) ?? 0;
  const topCss = typeof top === "number" ? `${top}px` : top;
  // How far `content` reaches up into the Hero; `styles/shell.css` applies it only where there is one.
  const heroOverlap = regionKey === "content" ? normalizeCssLength(config.heroOverlap) : null;
  const heroOverlapCss = heroOverlap == null || heroOverlap === 0
    ? null
    : typeof heroOverlap === "number" ? `${heroOverlap}px` : heroOverlap;
  const sticky = hasPhiFlag(config.flags, PhiCmsFlags.Sticky);
  // A preview shows the Region where it stands, so an author can see what they are editing.
  const reveal = previewMode ? "always" : readPhiCmsRegionReveal(regionKey, config);
  /*
   * Full height is a Sider's behaviour and nobody else's (LAYOUTING.md: "where the Region family
   * supports it"). The static renderer used to give every Region kind the viewport-height `calc` when
   * the flag was set, the client one only a Sider.
   */
  const fullHeight = isSider && hasPhiFlag(config.flags, PhiCmsFlags.FullHeight);
  /*
   * A revealing `header_top` sticks whatever its flag says: coming back into view at the top edge is what
   * revealing means, and only a sticky band has a top edge to come back to.
   */
  const footerSticks = phiCmsRegionFooterSticks(regionKey, config);
  const stuck = isHeader
    ? sticky || reveal !== "always"
    : footerSticks || (isSider && (sticky || fullHeight));
  const bottom = normalizeCssLength(config.offsetBottom) ?? 0;
  const stuckBottom = footerSticks ? (typeof bottom === "number" ? `${bottom}px` : bottom) : undefined;
  /*
   * The Header bands below `header_top` stick under it while it is in view and close up when it leaves.
   * `--phi-shell-header-top-stack` is how much of the viewport's top it holds right now; only a
   * `scroll-up` band ever publishes it (SHELL.md "Region visibility per Page"), so for every other Shell
   * it is unset and the offset is the one configured.
   */
  /*
   * A full-height Sider is a Shell column from the viewport's top and stands at its own offset; a sticky
   * one stands under the Header as it is measured right now (`phiCmsRegionSiderSticks`) and is at most as
   * tall as what is left of the viewport below that line.
   */
  const siderUnderHeader = isSider && sticky && !fullHeight;
  const stuckTop = !stuck || footerSticks
    ? undefined
    : isHeader && regionKey !== "header_top"
      ? regionKey === "header_bottom"
        // `offsetFrom: "header"` counts from the bottom of `header_main` (SHELL.md "`header_bottom` and `header_main`"),
        // which publishes what it holds; the default `window` counts from the window's top, under `header_top`.
        ? readPhiCmsRegionOffsetFrom(regionKey, config) === "header"
          ? `calc(${topCss} + var(--phi-shell-header-top-stack, 0px) + var(--phi-shell-header-main-stack, 0px))`
          : `calc(${topCss} + var(--phi-shell-header-top-stack, 0px))`
        : `calc(${topCss} + var(--phi-shell-header-top-stack, 0px))`
      : siderUnderHeader
        ? resolvePhiCmsRegionSiderStuckTop(topCss)
        : top;
  const blockSize = geometry.block.size?.css;
  const fullHeightSize =
    fullHeight && !blockSize
      ? `calc(100dvh - ${topCss})`
      : blockSize;
  // Below the Header as measured, and above a stuck Footer as measured: the room left between the two.
  const underHeaderMaxSize = siderUnderHeader
    ? `calc(100dvh - ${resolvePhiCmsRegionSiderStuckTop(topCss)} - var(${PHI_SHELL_STICKY_BOTTOM_PROPERTY}, 0px))`
    : undefined;
  const zIndex = config.zIndex ?? resolvePhiShellRegionZIndex(regionKey, hasPhiFlag(config.flags, PhiCmsFlags.FullHeight));

  /*
   * A Background config that paints nothing is not an authored ground. The Builder writes one onto every
   * Region draft it persists, so its presence would otherwise mean "authored" for every Region an author
   * has ever opened.
   */
  const surface = config.surface ?? null;
  const surfaceBackground: PhiCmsBackgroundWidgetConfig | null = surface?.background
    ? normalizePhiBackgroundWidgetConfig(surface.background)
    : null;
  const backgroundConfig = phiBackgroundWidgetConfigPaintsGround(surfaceBackground) ? surfaceBackground : null;
  /*
   * A tone turns the ground as well, by the rule every Surface follows (LAYOUTING.md "Surface tone"):
   * where the Background paints nothing, the Region takes its tone's container ground, which resolves
   * under the tone class the root element carries. That is a ground of the Region's own, so the Shell's
   * -- the Theme's record, the Chrome Overlay, a pane frosting either -- does not show beneath it.
   */
  const toneGround = phiSurfaceTakesToneGround(surface?.tone, backgroundConfig != null);
  /*
   * The Theme's Overlay as the ground (`base.kind: "theme"`). Without a tone a Chrome Region takes it the
   * way a Region without a Background does -- the `data-phi-shell-chrome` marker, so that where the Shell
   * draws its panes the pane behind shows through instead of a second frosting -- but over any ground the
   * Shell record sets. Every other Region, and a toned one, paints it itself, which under a tone's class
   * is the Overlay of the tone's mode.
   */
  const themeGround = backgroundConfig?.base.kind === "theme";
  const themeGroundIsShellChrome = themeGround
    && resolvePhiSurfaceToneClassName(surface?.tone) == null
    && phiRegionUsesShellChromeOverlay({ regionKey, backgroundConfig, grounds: [] });
  /*
   * A pane on a Region without a ground of its own frosts the Shell's ground for this Region -- the
   * Theme's record, or the family's fallback -- which is what glass on a bare Header has always meant.
   * A Region that paints its own ground carries its pane inside that Background, as every Surface does;
   * the tone's ground is one, so its pane stays on the box under that ground, as on a toned Layout.
   */
  const shellPane = backgroundConfig == null && !toneGround ? resolvePhiBackgroundPane(surfaceBackground) : null;
  const backgroundMoves =
    animatesBackground &&
    backgroundConfig != null &&
    resolvePhiBackgroundMotion(backgroundConfig) != null;
  /*
   * The ground in dark mode (`PhiSurface.backgroundDark`), for a Region that paints a ground of its own in
   * light mode: the page's mode picks between the two in CSS (`helpers/mode-paint.ts`). Not for the
   * Theme's Overlay, which is per mode already, nor for a moving picture, which the motion layer draws
   * from one Background.
   */
  const backgroundDarkConfig = backgroundConfig != null && !themeGround && !backgroundMoves && surface?.backgroundDark
    ? normalizePhiBackgroundWidgetConfig(surface.backgroundDark)
    : null;
  const groundFilterLight = backgroundConfig == null ? null : resolvePhiBackgroundGroundFilter(backgroundConfig);
  const groundFilterDark = backgroundDarkConfig == null ? null : resolvePhiBackgroundGroundFilter(backgroundDarkConfig);
  const groundFilter = backgroundDarkConfig && groundFilterLight !== groundFilterDark
    ? resolvePhiModeValue(groundFilterLight ?? "none", groundFilterDark ?? "none")
    : groundFilterLight;
  const layerPaint = (entry: PhiCmsBackgroundWidgetConfig) => resolvePhiBackgroundWidgetStyle({ ...entry, filter: null, motion: null });
  const ground: PhiSurfaceGround | null = backgroundConfig != null && groundFilter != null && !backgroundMoves
    ? {
      paint: backgroundDarkConfig
        ? composePhiModePaint(layerPaint(backgroundConfig), layerPaint(backgroundDarkConfig))
        : layerPaint(backgroundConfig),
      filter: groundFilter,
      motion: null,
    }
    : null;
  const backgroundStyle: CSSProperties | null = themeGroundIsShellChrome
    ? null
    : toneGround
    ? {
      ...(surfaceBackground ? resolvePhiBackgroundWidgetStyle(surfaceBackground) : {}),
      backgroundColor: resolvePhiSurfaceToneGround(surface?.tone),
    }
    : backgroundConfig == null || ground != null
      ? null
      : backgroundMoves
        ? resolvePhiBackgroundMotionHostStyle(backgroundConfig)
        : backgroundDarkConfig
          ? composePhiModePaint(resolvePhiBackgroundWidgetStyle(backgroundConfig), resolvePhiBackgroundWidgetStyle(backgroundDarkConfig))
          : resolvePhiBackgroundWidgetStyle(backgroundConfig);

  const chromeInput = {
    shadow: surface?.shadow ?? undefined,
    effect: shellPane ?? undefined,
    tokens: paint.kind === "live" ? paint.tokens : undefined,
  };
  const chrome: Record<"light" | "dark", PhiShellRegionChrome> = {
    light: resolvePhiShellRegionChrome(regionKey, shellTheme, { ...chromeInput, mode: "light" }),
    dark: resolvePhiShellRegionChrome(regionKey, shellTheme, { ...chromeInput, mode: "dark" }),
  };
  /*
   * The Shell Chrome Overlay (SHELL.md) is decided on both modes' grounds, by both renderers. A Region
   * that authored a ground for either mode authored chrome of its own, and the static renderer can only
   * say so once, as the `data-phi-shell-chrome` marker; the client one used to ask about its live mode
   * alone, so the same Region took the overlay in one renderer and not in the other.
   *
   * The config asked about is the one that survived `phiBackgroundWidgetConfigPaintsGround` above, not
   * the stored one: the Builder persists an empty Background record for every Region an author has ever
   * opened, and the raw value is never null for those.
   */
  /*
   * A band in a frame wears a box of its own inside the band, as a floating bar does: the family's pane
   * steps back and takes its Shadow along, and the band paints no Overlay behind the box.
   */
  const paintsOwnBox = rootPaintsGround || bandFrame != null;
  const usesShellChromeOverlay = paintsOwnBox
    ? false
    : themeGround
    ? themeGroundIsShellChrome
    : !toneGround && phiRegionUsesShellChromeOverlay({
      regionKey,
      backgroundConfig,
      pane: shellPane,
      grounds: [chrome.light.background, chrome.dark.background],
    });

  /*
   * The ground. Published, it is the pair of custom properties `shell.css` paints from, because it may
   * be a colour or a gradient and only CSS can tell which without guessing; nothing inline may name a
   * ground then, or it would win over the switch. That is what a glass Effect did: its tint is a colour
   * computed for one mode, and the light one, set inline, stayed on in dark mode. The tint is already
   * each mode's ground, so the inline colour now points at the switched variable instead of holding a
   * value.
   *
   * Live, the mode is known and the ground is painted inline, as a longhand: the same style carries
   * longhands from an authored Background and from the overlay, and React warns when a rerender has to
   * drop one of those from an element whose `background` shorthand is still set.
   */
  const liveChrome = paint.kind === "live" ? chrome[paint.mode] : null;
  /*
   * A toned Region publishes no Shell ground: `shell.css` would paint a gradient one beneath its own. Nor
   * does one whose ground is the Theme's: the Overlay stands where the Shell record's ground would.
   */
  const withoutShellGround = toneGround || themeGround;
  const modeStyle: PhiCmsRegionShellModeStyle = liveChrome
    ? {}
    : {
      ...(chrome.light.background == null || withoutShellGround
        ? {}
        : { "--phi-region-background-light": String(chrome.light.background) }),
      ...(chrome.dark.background == null || withoutShellGround
        ? {}
        : { "--phi-region-background-dark": String(chrome.dark.background) }),
      "--phi-region-color-light": String(chrome.light.color),
      "--phi-region-color-dark": String(chrome.dark.color),
    };
  const paintedChrome = liveChrome ?? chrome.light;
  const effectStyle: CSSProperties | undefined =
    liveChrome || paintedChrome.effectStyle?.backgroundColor == null
      ? paintedChrome.effectStyle
      : { ...paintedChrome.effectStyle, backgroundColor: "var(--phi-region-background)" };
  const groundStyle = liveChrome && backgroundStyle == null && !themeGround
    ? resolvePhiShellRegionGroundStyle(liveChrome.background)
    : {};
  const typography = resolvePhiShellRegionTypography(regionKey, shellTheme, {
    fontSize: config.fontSize,
    lineHeight: config.lineHeight,
  });

  const effectsConfig: Partial<PhiRenderableBlock> = {
    visibility,
    enabled,
    size: config.size,
    minSize: config.minSize,
    maxSize: config.maxSize,
    collapsedSizeHint: config.collapsedSizeHint,
    zIndex,
    opacity: config.opacity,
    effects: config.effects,
  };
  const effectsAttributes = resolveRenderableBlockEffectsAttributes(effectsConfig);
  const viewportFlags = typeof config.viewportFlags === "number" && config.viewportFlags !== 0
    ? config.viewportFlags
    : undefined;

  /*
   * Geometry, each property written once. The copies used to write a property, then write it again from
   * the block geometry further down, and which one won depended on where each copy put its spread: a
   * stated width lost to `100%` in one, a full-height minimum lost to `min-height: 0` in the other.
   *
   * A Sider sizes from its own width and the stated bounds may still clamp it. Every other Region fills
   * its host unless it states a width, and a Region with a maximum width is a centred column in it
   * (SHELL.md "Page Layout Boundary") -- the inline margins carry the centring, since the frame forces
   * `margin: 0` and a `margin` in the Region config is not a thing the renderer reads.
   */
  const geometryStyle: CSSProperties = isSider
    ? {
      width: siderWidth,
      minWidth: geometry.inline.min?.css ?? siderWidth,
      maxWidth: geometry.inline.max?.css ?? siderWidth,
      height: fullHeightSize,
      minHeight: geometry.block.min?.css ?? (fullHeight ? fullHeightSize : undefined),
      maxHeight: geometry.block.max?.css ?? underHeaderMaxSize,
      alignSelf: fullHeight ? "stretch" : "start",
      flex: fullHeight ? "1 1 auto" : undefined,
      overflowX: "visible",
      overflowY: fullHeight || siderUnderHeader ? "auto" : "visible",
    }
    : {
      width: geometry.inline.size?.css ?? "100%",
      minWidth: geometry.inline.min?.css ?? 0,
      maxWidth: geometry.inline.max?.css,
      height: blockSize,
      minHeight: geometry.block.min?.css,
      maxHeight: geometry.block.max?.css,
    };

  /*
   * The frame (SHELL.md "The Shell's frame for a Page band"): its Surface on the content wrapper, the box
   * that carries the Region's padding and fills the root; its inset as the root's padding, so the box
   * stands off the band's edge. Padding rather than margin, because a Hero sets the root's top margin,
   * and a band's measured height then counts the inset. The root is `width: 100%`, so with padding it is
   * measured border-box.
   */
  const frameSurface = bandFrame ? resolvePhiSurfaceStyle(bandFrame.surface, { cornerFallback: PHI_LAYOUT_SURFACE_RADIUS }) : null;
  const frameInsetStyle: CSSProperties = bandFrame
    ? { padding: resolvePhiCmsPageBandFrameInsetPadding(bandFrame), boxSizing: "border-box" }
    : { padding: 0 };
  // The frame's minimum height is the box's; a height the Page states for its band wins.
  const frameMinHeight = bandFrame?.minHeight && !blockSize ? `${bandFrame.minHeight}px` : undefined;

  const rootStyle: CSSProperties = {
    ...frameInsetStyle,
    ...modeStyle,
    ...(backgroundStyle ?? {}),
    position: stuck ? "sticky" : "relative",
    top: stuckTop,
    insetBlockStart: isHeader ? stuckTop : undefined,
    bottom: stuckBottom,
    zIndex,
    ...geometryStyle,
    color: liveChrome ? liveChrome.color : "var(--phi-region-color)",
    ...effectStyle,
    ...groundStyle,
    ...(usesShellChromeOverlay ? PHI_CMS_REGION_SHELL_CHROME_OVERLAY_STYLE : {}),
    boxShadow: combinePhiBoxShadows(
      typeof backgroundStyle?.boxShadow === "string" ? backgroundStyle.boxShadow : undefined,
      paintedChrome.effectStyle?.boxShadow,
      paintedChrome.shadow,
    ),
    ...(typography.fontSize ? { fontSize: typography.fontSize } : {}),
    ...(typography.lineHeight ? { lineHeight: typography.lineHeight } : {}),
    ...resolveRegionEdgeStyle(surface, regionKey, family),
    ...(config.opacity == null ? {} : { opacity: config.opacity }),
    ...(enabled ? {} : { opacity: Math.min(config.opacity ?? 1, 0.5), pointerEvents: "none" }),
    ...(visibility === "collapsed" ? { overflow: "hidden" } : {}),
    ...resolveRenderableBlockEffectsStyle(effectsConfig),
    ...(backgroundMoves || ground != null ? { isolation: "isolate" } : {}),
    ...style,
    margin: 0,
    ...(!isSider && geometry.inline.max != null ? { marginInline: "auto" } : {}),
    /*
     * A `hover` band takes no room: its own height comes off again below it, so its grid track collapses
     * and the Page starts at the top. What the client measured stands in for a height nobody stated.
     */
    ...(reveal === "hover"
      ? { marginBlockEnd: `calc(-1 * ${blockSize ?? "var(--phi-region-reveal-extent, 0px)"})` }
      : {}),
    ...(reveal === "always" ? {} : { "--phi-region-reveal-offset": topCss } as CSSProperties),
    ...(heroOverlapCss ? { "--phi-region-hero-overlap": heroOverlapCss } as CSSProperties : {}),
  };

  return {
    family,
    element: isHeader ? "header" : family === "footer" ? "footer" : isSider ? "aside" : "div",
    visibility,
    enabled,
    reveal,
    siderWidth,
    siderCollapsedWidth,
    tone: surface?.tone ?? null,
    backgroundConfig,
    animatesBackground: backgroundMoves,
    ground,
    borderLine: resolveRegionBorderLine(surface),
    effectsConfig,
    attributes: {
      "data-phi-region-key": regionKey,
      ...(isSider && landmarkLabel ? { "aria-label": landmarkLabel } : {}),
      "data-phi-region-type": regionType,
      "data-phi-shell-chrome": usesShellChromeOverlay ? "true" : undefined,
      /*
       * A band with a ground of its own (SHELL.md): `band` where the Region paints it -- a tone, or an
       * authored Background other than the Theme's Overlay taken as the Shell's -- and `box` where its top
       * Layout does, which is a bar inside the band rather than the band. `shell.css` lets the family's
       * pane step aside for either, and for a `box` takes the pane's Shadow away too: the frame's edge
       * would run the full width behind a bar that is narrower.
       */
      "data-phi-shell-own-ground": paintsOwnBox
        ? "box"
        : resolvePhiSurfaceToneClassName(surface?.tone) != null || (backgroundConfig != null && !themeGroundIsShellChrome)
          ? "band"
          : undefined,
      "data-phi-renderable-block": "true",
      "data-phi-signal-receiver": createPhiSignalAddress("region", regionKey),
      "data-phi-block-visibility": visibility,
      "data-phi-viewport-flags": viewportFlags,
      "data-phi-block-enabled": enabled ? "true" : "false",
      "data-phi-region-reveal": reveal === "always" ? undefined : reveal,
      // `styles/shell.css` takes this Sider out of its column on a phone; `PhiShellSiderDrawer` opens it.
      "data-phi-sider-mobile": phiCmsRegionSiderOpensAsDrawer(regionKey, config) ? "drawer" : undefined,
      ...effectsAttributes,
      className: ["phi-cms-region-shell", resolvePhiSurfaceToneClassName(surface?.tone), className]
        .filter(Boolean)
        .join(" "),
    },
    style: rootStyle,
    contentStyle: {
      ...(frameSurface?.style ?? {}),
      ...resolvePhiPaddingStyle({
        padding: config.padding,
        paddingTop: config.paddingTop,
        paddingRight: config.paddingRight,
        paddingBottom: config.paddingBottom,
        paddingLeft: config.paddingLeft,
      }),
      ...(frameMinHeight ? { minHeight: frameMinHeight } : {}),
    },
    contentAttributes: phiSlotContainerAttributes(rootQueriesRoom),
    contentClassName: ["phi-cms-region-shell__content", frameSurface?.className].filter(Boolean).join(" "),
    frameGround: frameSurface?.ground ?? null,
    frameTone: bandFrame?.surface.tone ?? null,
  };
}
