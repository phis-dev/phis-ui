import type { CSSProperties } from "react";

import {
  normalizePhiBackgroundWidgetConfig,
  resolvePhiBackgroundFilter,
  resolvePhiBackgroundWidgetStyle,
  type PhiBackgroundImageSourceKind,
  type PhiBackgroundMotionMode,
  type PhiCmsBackgroundWidgetConfig,
} from "../widgets/config/background";
import type { PhiBackgroundFilter, PhiGlassLayoutEffectId, PhiShadow } from "../../types/layout-style";
import type { PhiSiteThemeRoot } from "../../types/site-theme";
import type { PhiThemeMode } from "../../theme/phi-theme-presets";
import type { PhiCmsRegionOffsetFrom, PhiCmsRegionReveal } from "../../types/cms-presets";

/**
 * The Shell Chrome Overlay (SHELL.md "Root Background and Shell Backdrop Layers").
 *
 * One site-owned ground shared by the Header, Sider and Footer Regions, published as custom properties
 * on the Root Layout element and consumed by those Regions in `styles/shell.css`. It is not a layer of
 * its own: the Shell grid tiles completely, so the Chrome Regions already are the frame around Content
 * and Hero, and letting them paint it keeps every sticky, collapsed and viewport-hidden case correct
 * without measuring anything.
 *
 * What the Regions cannot do for themselves is agree on where the picture starts. The overlay is drawn
 * with `background-attachment: fixed` so every Region shows its own window onto one viewport-sized
 * painting: a gradient runs from the Header into the Sider, and a Pattern keeps its grid across the
 * seam.
 */

/**
 * The Filters the overlay offers and honours, which are the two glass panes.
 *
 * The overlay is not a layer above the Chrome, it is the Chrome's own ground, handed to the Regions as
 * custom properties rather than as a layer of its own -- so there is no separate paint for `blur` to
 * soften without softening the Header's text. A pane acts on what is behind the Region instead, which is
 * exactly what a shared frame over a scrolling Page wants, and both strengths of it belong to a frame --
 * `glass` where the Page should read as frosted underneath, `haze` where it should stay almost legible.
 * A wash of colour over the frame is an Overlay rather than a Filter, and the overlay offers those
 * unnarrowed.
 */
export const PHI_SHELL_CHROME_OVERLAY_FILTERS: readonly PhiBackgroundFilter[] = ["glass", "haze", "clear"];

/**
 * The Base kinds the overlay offers and honours, which is the whole contract.
 *
 * A picture included. The overlay is anchored to the viewport, so the frame is not four surfaces that
 * each need their own picture: Header, Siders and Footer show their own window onto one viewport-sized
 * painting, and what the frame draws is a passepartout around the Page. That is the same mechanism a
 * gradient already uses to stay continuous across the seam between a Header and the Sider beside it.
 *
 * What the frame shows of a picture is its edges -- a band along the top, two narrow columns, a band
 * along the bottom -- so the pictures that work here are flat ones: textures, fields of colour, the
 * outer reaches of a landscape. A picture whose subject sits in the middle has that subject behind the
 * Content, where the frame never reaches.
 */
export const PHI_SHELL_CHROME_OVERLAY_BASE_KINDS: readonly PhiCmsBackgroundWidgetConfig["base"]["kind"][] = [
  "none",
  "color",
  "gradient",
  "image",
];

/**
 * Where the overlay's picture comes from, which is the Site's own Media library and nothing else.
 *
 * The same rule the Root Background follows, for the same reason: the frame every Page stands in must
 * not hang off a server nobody here controls.
 */
export const PHI_SHELL_CHROME_OVERLAY_IMAGE_SOURCE_KINDS: readonly PhiBackgroundImageSourceKind[] = [
  "asset",
];

/**
 * Motion is not offered: the overlay is anchored to the viewport, so nothing it could travel against
 * ever moves. Same reason `fixed` is withheld from the Root Background.
 */
export const PHI_SHELL_CHROME_OVERLAY_MOTION_MODES: readonly PhiBackgroundMotionMode[] = ["static"];

export type PhiShellChromeOverlayVariables = Record<`--phi-shell-chrome-${string}`, string>;

/**
 * The Regions that paint the overlay.
 *
 * The Shell grid tiles completely, so once Content and Hero are taken out what is left is exactly the
 * frame. Content and Hero stay out because the overlay would paint over their content, and a Drawer is
 * an Overlay surface rather than Shell chrome.
 */
const PHI_SHELL_CHROME_OVERLAY_REGION_KEYS: readonly string[] = [
  "header_top",
  "header_main",
  "header_bottom",
  "sider_left",
  "sider_right",
  "footer_top",
  "footer_main",
  "footer_bottom",
];

/**
 * Whether this Region paints the shared overlay, which it does while it authored nothing itself -- or
 * while what it authored is the overlay.
 *
 * A Region that authored its own chrome paints over the Theme, and that is how an Area keeps a look of
 * its own. Authored means every carrier, not just one: the Region Surface's Background, the ground the
 * Shell record sets, and a glass pane the Region asks for over that ground. Reading only the
 * first let the Builder's Sider take the Site's overlay on top of the container ground it paints on
 * purpose, which is what this exists to prevent.
 *
 * A Background whose Base is `theme` states the overlay, so a Chrome Region takes it whatever the Shell
 * record says. The caller asks this only for a Region without a tone: a toned one wants the overlay of
 * its tone's mode, which it paints itself (`PHI_BACKGROUND_THEME_STYLE`).
 */
export function phiRegionUsesShellChromeOverlay({
  regionKey,
  backgroundConfig,
  pane,
  grounds,
}: {
  regionKey: string;
  backgroundConfig?: unknown;
  pane?: PhiGlassLayoutEffectId | null;
  grounds: readonly (string | number | null | undefined)[];
}): boolean {
  if (!PHI_SHELL_CHROME_OVERLAY_REGION_KEYS.includes(regionKey)) {
    return false;
  }
  if (backgroundConfig != null && normalizePhiBackgroundWidgetConfig(backgroundConfig).base.kind === "theme") {
    return true;
  }
  return (
    backgroundConfig == null &&
    pane == null &&
    grounds.every((ground) => ground == null)
  );
}

function readPhiShellChromeOverlayConfig(
  root: PhiSiteThemeRoot | null | undefined,
  mode: PhiThemeMode,
): PhiCmsBackgroundWidgetConfig | null {
  return (mode === "dark" ? root?.chrome?.dark : root?.chrome?.light) ?? null;
}

/**
 * The overlay as this surface renders it, narrowed to what it offers.
 *
 * A stored value is never rewritten. A Base or a Filter the overlay does not offer simply resolves
 * away, which is what the Control shows for it too.
 */
export function resolvePhiShellChromeOverlayConfig(
  config: unknown,
): PhiCmsBackgroundWidgetConfig {
  const normalized = normalizePhiBackgroundWidgetConfig(config);
  /*
   * The Base is narrowed first and the Filter resolved against the result, not against what is stored.
   * The narrowing can only ever take a Base away, and a Filter that needed the Base it took has to go
   * with it -- `glass` on a picture is the case, and the shared resolver already answers it.
   */
  const narrowed: PhiCmsBackgroundWidgetConfig = {
    ...normalized,
    base: PHI_SHELL_CHROME_OVERLAY_BASE_KINDS.includes(normalized.base.kind)
      ? normalized.base
      : { kind: "none" },
    motion: null,
  };
  const filter = resolvePhiBackgroundFilter(narrowed);
  return {
    ...narrowed,
    filter: filter && PHI_SHELL_CHROME_OVERLAY_FILTERS.includes(filter) ? filter : null,
  };
}

/**
 * What the overlay paints for one mode, or `null` where the mode has nothing configured.
 */
export function resolvePhiShellChromeOverlayStyle(
  root: PhiSiteThemeRoot | null | undefined,
  mode: PhiThemeMode,
): CSSProperties | null {
  const configured = readPhiShellChromeOverlayConfig(root, mode);
  return configured
    ? resolvePhiBackgroundWidgetStyle(resolvePhiShellChromeOverlayConfig(configured))
    : null;
}

function assignPhiShellChromeOverlayModeVariables(
  variables: PhiShellChromeOverlayVariables,
  mode: PhiThemeMode,
  style: CSSProperties | null,
) {
  if (!style) {
    return;
  }

  const entries: ReadonlyArray<readonly [string, unknown]> = [
    ["image", style.backgroundImage],
    ["size", style.backgroundSize],
    ["position", style.backgroundPosition],
    ["repeat", style.backgroundRepeat],
    ["color", style.backgroundColor],
    ["filter", style.backdropFilter],
  ];

  for (const [name, value] of entries) {
    if (typeof value === "string" && value.trim()) {
      variables[`--phi-shell-chrome-${name}-${mode}`] = value;
    }
  }
}

/**
 * The overlay as custom properties for both modes at once.
 *
 * Both modes are published rather than the active one, so the switch stays where every other Region
 * value switches it: a CSS rule keyed on `data-phi-theme-mode`. A mode with no overlay publishes
 * nothing and falls through to the Region's own ground.
 */
export function resolvePhiShellChromeOverlayVariables(
  root: PhiSiteThemeRoot | null | undefined,
): PhiShellChromeOverlayVariables {
  const variables: PhiShellChromeOverlayVariables = {};
  assignPhiShellChromeOverlayModeVariables(variables, "light", resolvePhiShellChromeOverlayStyle(root, "light"));
  assignPhiShellChromeOverlayModeVariables(variables, "dark", resolvePhiShellChromeOverlayStyle(root, "dark"));
  /*
   * The Shadows ride along as custom properties for the same reason the ground does: the panes are
   * composed by the Shell, which never sees the Theme, and a property published once on the Root Layout
   * reaches every one of them. No light and dark pair here -- a Shadow is an edge, not a ground.
   */
  const shadows = resolvePhiShellChromePaneShadows(root);
  for (const [family, value] of Object.entries(shadows)) {
    if (value) {
      variables[`--phi-shell-chrome-shadow-${family}`] = value;
    }
  }
  return variables;
}

/**
 * One Header band, as the pane's sticky offset needs to see it.
 */
export type PhiShellChromePaneBand = {
  sticky?: boolean;
  offsetTop?: string | number | null;
  height?: string | number | null;
  /** Read for `header_bottom` only: where its `offsetTop` counts from (`PhiCmsRegionConfig.offsetFrom`). */
  offsetFrom?: PhiCmsRegionOffsetFrom;
} | null | undefined;

export function readPhiShellChromePanePixels(value: string | number | null | undefined): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const match = /^\s*(-?\d+(?:\.\d+)?)px\s*$/.exec(value);
  return match ? Number(match[1]) : null;
}

/**
 * Where the Header pane sticks, which is the one thing about it the grid cannot answer.
 *
 * Every other case the pane handles falls out of the grid: an absent band collapses its track, a
 * hidden one does the same, a collapsed Sider narrows its column. Sticking does not, because a grid
 * area has no opinion about scrolling.
 *
 * The pane stays one element even where the bands above the first sticky one scroll away, and it does
 * that by sticking at a negative offset instead of splitting in two. A pane over a 55px band that does
 * not stick, above bands that stick at 0, sticks at -55px: it travels up until exactly the part that
 * scrolled away has left the viewport, and what remains standing is the sticky extent. Splitting it
 * would put a seam back at rest, which is what the pane exists to remove.
 *
 * Answers `null` where the offset cannot be known -- no band sticks at all, or a band above the first
 * sticky one has no pixel height to travel by. A pane that does not stick is wrong only while
 * scrolling; a pane that sticks at a guessed offset is wrong the whole time.
 */
export function resolvePhiShellChromePaneStickyTop(
  bands: readonly PhiShellChromePaneBand[],
): string | null {
  const firstSticky = bands.findIndex((band) => band?.sticky === true);
  if (firstSticky < 0) {
    return null;
  }

  let travel = 0;
  for (const band of bands.slice(0, firstSticky)) {
    if (band == null) {
      continue;
    }
    const height = readPhiShellChromePanePixels(band.height);
    if (height == null) {
      return null;
    }
    travel += height;
  }

  const offsetTop = readPhiShellChromePanePixels(bands[firstSticky]?.offsetTop) ?? 0;
  return `${offsetTop - travel}px`;
}

/**
 * The room `header_top` holds, published on the Shell element while the browser decides it (SHELL.md
 * "Region visibility per Page"): `extent` is the height of its track, `stack` the part of the viewport's
 * top a `scroll-up` band holds right now.
 */
export const PHI_SHELL_HEADER_TOP_EXTENT_PROPERTY = "--phi-shell-header-top-extent";
export const PHI_SHELL_HEADER_TOP_STACK_PROPERTY = "--phi-shell-header-top-stack";

/**
 * The room `header_main` holds under the viewport's top while it sticks: its own `offsetTop` plus its
 * height, published on the Shell element. A `header_bottom` with `offsetFrom: "header"` counts its
 * `offsetTop` from the bottom of this (SHELL.md "`header_bottom` and `header_main`"), so `0` means directly
 * under the main band whatever its height in the Theme; the default `window` ignores it.
 * Unlike `header_top`'s room it is never decided by the browser: the server writes it from the Region
 * config for the Page it renders, and it stays. Unset it reads `0px`.
 */
export const PHI_SHELL_HEADER_MAIN_STACK_PROPERTY = "--phi-shell-header-main-stack";

/**
 * How much of the viewport's top `header_main` holds while the Page scrolls: `offsetTop + height` for a
 * sticky band with a pixel height, and nothing otherwise.
 *
 * - Absent or hidden band: `0`, there is nothing to stand under.
 * - Not sticky: `0`. The band scrolls away, so a sticky `header_bottom` ends up at the top (under
 *   `header_top`) and not under a band that is no longer there. At rest it stands in the flow below it.
 * - Sticky without a pixel height: `0` as well; an unknown height is never guessed (a Region of an Area
 *   preset always has one, the Shell record's).
 */
export function resolvePhiShellHeaderMainStack(headerMain: PhiShellChromePaneBand): number {
  if (headerMain == null || headerMain.sticky !== true) {
    return 0;
  }
  const height = readPhiShellChromePanePixels(headerMain.height);
  if (height == null) {
    return 0;
  }
  return (readPhiShellChromePanePixels(headerMain.offsetTop) ?? 0) + height;
}

/**
 * The Header's measured bottom: the lowest bottom of every Header band stuck right now, written on the
 * Shell by `usePhiShellStickyTop` (components/shell/use-phi-shell-sticky-top.ts). A sticky Table header
 * and a stuck Sider stand under it; unset, it reads `0px`.
 */
export const PHI_SHELL_STICKY_TOP_PROPERTY = "--phi-shell-sticky-top";

/**
 * The Footer's measured top, from below: how much of the viewport's bottom a stuck `footer_bottom` holds
 * right now, written on the Shell by `usePhiShellStickyBottom` (components/shell/use-phi-shell-sticky-bottom.ts).
 * A Sider stuck under the Header ends above it; unset, it reads `0px`.
 */
export const PHI_SHELL_STICKY_BOTTOM_PROPERTY = "--phi-shell-sticky-bottom";

/**
 * How `header_top` behaves where the browser decides it, as far as the Header pane is concerned.
 */
export type PhiShellHeaderTopBehaviour = {
  /** It stands on some Pages and not on others. */
  scoped: boolean;
  reveal: PhiCmsRegionReveal;
};

/**
 * Where the Header pane sticks when `header_top` may come and go.
 *
 * The server knows the first Page and nothing after it, so the band's travel is written as the room
 * the browser publishes, with the server's own answer as the fallback until it does:
 *
 * - `hover` takes no room at all, and the pane is the bands below it.
 * - `scroll-up` sticks, and the pane rises by exactly the part of the band that has left.
 * - A scoped band that scrolls away travels its published extent, which is nothing on a Page it is not
 *   on. A scoped band that sticks needs nothing: absent, the next sticky band stands where it stood.
 */
export function resolvePhiShellHeaderPaneStickyTop(
  headerTop: PhiShellChromePaneBand,
  headerMain: PhiShellChromePaneBand,
  behaviour: PhiShellHeaderTopBehaviour | null,
  initial: { extent: number; stack: number },
): string | null {
  return resolvePhiShellHeaderPaneBands(headerTop, [headerMain], behaviour, initial);
}

function resolvePhiShellHeaderPaneBands(
  headerTop: PhiShellChromePaneBand,
  lower: readonly PhiShellChromePaneBand[],
  behaviour: PhiShellHeaderTopBehaviour | null,
  initial: { extent: number; stack: number },
): string | null {
  if (headerTop == null || behaviour == null || (!behaviour.scoped && behaviour.reveal === "always")) {
    return resolvePhiShellChromePaneStickyTop([headerTop, ...lower]);
  }
  if (behaviour.reveal === "hover") {
    return resolvePhiShellChromePaneStickyTop([null, ...lower]);
  }
  const extent = `var(${PHI_SHELL_HEADER_TOP_EXTENT_PROPERTY}, ${initial.extent}px)`;
  if (behaviour.reveal === "scroll-up") {
    const offsetTop = readPhiShellChromePanePixels(headerTop.offsetTop) ?? 0;
    return `calc(${offsetTop}px - ${extent} + var(${PHI_SHELL_HEADER_TOP_STACK_PROPERTY}, ${initial.stack}px))`;
  }
  if (headerTop.sticky === true) {
    return resolvePhiShellChromePaneStickyTop([headerTop, ...lower]);
  }
  // Unknown travel stays unknown: the same refusal as for a band without a pixel height.
  if (readPhiShellChromePanePixels(headerTop.height) == null) {
    return null;
  }
  const below = resolvePhiShellChromePaneStickyTop([null, ...lower]);
  return below == null ? null : `calc(${below} - ${extent})`;
}

/**
 * The one Header pane of the embedded topology without a left Sider, where the family is a rectangle
 * (`header_bottom` is as wide as the other bands) and one pane can cover all three bands. Answers
 * `single: false` where one sticky pane cannot serve the bands; the Shell then keeps its two panes.
 *
 * One pane stands for every band from the first sticky one down, so it serves only
 * - no `header_bottom` (nothing to cover),
 * - a `header_bottom` that does not stick while nothing above it sticks either (the pane stays in the
 *   flow with everything),
 * - a sticky `header_bottom` without a gap under `header_main` (`offsetFrom: "header"` and `offsetTop` 0, or
 *   `window` and an `offsetTop` equal to what `header_main` holds, which is where the band sticks anyway;
 *   anything else slides over `header_main` or leaves a gap) whose lower bands all stick
 *   from the first sticky one on (a non-sticky band below a sticky one would stay covered after it
 *   scrolled away).
 */
export function resolvePhiShellHeaderSinglePane(
  headerTop: PhiShellChromePaneBand,
  headerMain: PhiShellChromePaneBand,
  headerBottom: PhiShellChromePaneBand,
  behaviour: PhiShellHeaderTopBehaviour | null,
  initial: { extent: number; stack: number },
): { single: boolean; stickyTop: string | null } {
  const topOnly = resolvePhiShellHeaderPaneStickyTop(headerTop, headerMain, behaviour, initial);
  if (headerBottom == null) {
    return { single: true, stickyTop: topOnly };
  }
  const topSticks = headerTop != null && (headerTop.sticky === true || behaviour?.reveal === "scroll-up");
  if (headerBottom.sticky !== true) {
    const anySticky = topSticks || headerMain?.sticky === true;
    return anySticky ? { single: false, stickyTop: topOnly } : { single: true, stickyTop: null };
  }
  const offsetTop = headerBottom.offsetTop == null ? 0 : readPhiShellChromePanePixels(headerBottom.offsetTop);
  // The gap under `header_main`: with `window` the band counts from the window's top, so what `header_main`
  // holds is already part of its offset; with `header` it is not.
  const gap = offsetTop == null
    ? null
    : headerBottom.offsetFrom === "header"
      ? offsetTop
      : offsetTop - resolvePhiShellHeaderMainStack(headerMain);
  if (gap !== 0) {
    return { single: false, stickyTop: topOnly };
  }
  // Stickiness of the bands the pane covers, top to bottom; `hover` takes no room, so `header_top` is left out.
  const sticks = [
    ...(headerTop == null || behaviour?.reveal === "hover" ? [] : [topSticks]),
    ...(headerMain == null ? [] : [headerMain.sticky === true]),
    true,
  ];
  const firstSticky = sticks.indexOf(true);
  if (sticks.slice(firstSticky).includes(false)) {
    return { single: false, stickyTop: topOnly };
  }
  const stickyTop = resolvePhiShellHeaderPaneBands(headerTop, [headerMain, headerBottom], behaviour, initial);
  return stickyTop == null ? { single: false, stickyTop: topOnly } : { single: true, stickyTop };
}

/**
 * Where the second Header pane, the one over `header_bottom` in the embedded topology, sticks.
 *
 * Exactly where the band sticks: its own `offsetTop` plus what `header_top` holds, and what `header_main`
 * holds where the band counts from it (`offsetFrom: "header"`), the same expression the Region renderer
 * writes for the band. A pane that stayed in the flow would scroll
 * away behind a band that stays. A band that does not stick leaves the pane in the flow, and so does an
 * `offsetTop` that is not a pixel value, which is never guessed.
 */
export function resolvePhiShellHeaderBottomPaneStickyTop(headerBottom: PhiShellChromePaneBand): string | null {
  if (headerBottom?.sticky !== true) {
    return null;
  }
  const offsetTop = headerBottom.offsetTop == null ? 0 : readPhiShellChromePanePixels(headerBottom.offsetTop);
  if (offsetTop == null) {
    return null;
  }
  const mainStack = headerBottom.offsetFrom === "header" ? ` + var(${PHI_SHELL_HEADER_MAIN_STACK_PROPERTY}, 0px)` : "";
  return `calc(${offsetTop}px + var(${PHI_SHELL_HEADER_TOP_STACK_PROPERTY}, 0px)${mainStack})`;
}

/**
 * Which pane a Shadow belongs to, and therefore which way it points.
 */
export type PhiShellChromePaneFamily = "header" | "sider-left" | "sider-right" | "footer";

/*
 * The offsets a preset takes per family.
 *
 * The shared presets resolve to Ant's own multi-part Shadow variables, which are opaque at author time
 * and point down. A frame needs three other directions, and a value that only exists in the browser
 * cannot be turned around, so the presets are expressed here as offsets instead: the same two steps of
 * weight the shared contract offers, pointed at the edge the family actually has. `custom` is passed
 * through untouched, because an author who wrote a Shadow by hand has already said where it goes.
 */
const PHI_SHELL_CHROME_PANE_SHADOW_GEOMETRY: Record<
  PhiShellChromePaneFamily,
  { x: number; y: number }
> = {
  header: { x: 0, y: 1 },
  "sider-left": { x: 1, y: 0 },
  "sider-right": { x: -1, y: 0 },
  footer: { x: 0, y: -1 },
};

const PHI_SHELL_CHROME_PANE_SHADOW_WEIGHTS = {
  soft: { offset: 2, blur: 8, alpha: 0.08 },
  strong: { offset: 4, blur: 16, alpha: 0.16 },
} as const;

/**
 * The Shadow one pane casts, pointed at the edge its family owns.
 *
 * A Sider's edge is its outer inline one, so the left pane casts towards the Content and the right pane
 * away from it; under RTL the whole frame mirrors with the writing mode and the two swap by themselves,
 * because the panes swap with it.
 */
export function resolvePhiShellChromePaneShadow(
  shadow: PhiShadow | null | undefined,
  family: PhiShellChromePaneFamily,
): string | undefined {
  if (shadow == null || shadow === "none") {
    return undefined;
  }

  if (typeof shadow !== "string") {
    return shadow.value;
  }

  const weight = PHI_SHELL_CHROME_PANE_SHADOW_WEIGHTS[shadow];
  if (!weight) {
    return undefined;
  }

  const { x, y } = PHI_SHELL_CHROME_PANE_SHADOW_GEOMETRY[family];
  return `${x * weight.offset}px ${y * weight.offset}px ${weight.blur}px rgba(0, 0, 0, ${weight.alpha})`;
}

/**
 * The Shadow each pane casts, read off the Theme.
 *
 * Both Siders take the one Sider entry: they are the same edge of the same frame seen from two sides,
 * and asking an author to keep two values in step would only let them drift.
 */
export function resolvePhiShellChromePaneShadows(
  root: PhiSiteThemeRoot | null | undefined,
): Record<PhiShellChromePaneFamily, string | undefined> {
  const shadow = root?.chrome?.shadow;

  return {
    header: resolvePhiShellChromePaneShadow(shadow?.header, "header"),
    "sider-left": resolvePhiShellChromePaneShadow(shadow?.sider, "sider-left"),
    "sider-right": resolvePhiShellChromePaneShadow(shadow?.sider, "sider-right"),
    footer: resolvePhiShellChromePaneShadow(shadow?.footer, "footer"),
  };
}
