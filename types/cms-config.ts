import type { CSSProperties } from "react";
import { normalizePhiRenderableBlockResponsiveSize } from "../helpers/renderable-block-normalizers";
import { readPhiControlSize, type PhiControlSize } from "./control";
import { readPhiCmsMountPolicy, type PhiCmsMountPolicy } from "./cms-mount-policy";
import {
  clampPhiSequenceTransitionMs,
  readPhiMotionEasing,
  type PhiMotionEasing,
  PHI_SEQUENCE_ANCHORS,
  PHI_SEQUENCE_TRANSITIONS,
  type PhiSequenceAnchor,
  type PhiSequenceTransition,
} from "../helpers/motion";
import { readPhiLengthValue, type PhiCssLength } from "./length";
import type { PhiResponsiveValue } from "./responsive";

import {
  isPhiAnchorWidgetPlacement,
  resolvePhiRenderableBlockAnchor,
} from "../components/controls/phi-anchor-control-contract";
import {
  readCssSize,
  readRenderableBlockConfig,
} from "../components/widgets/config/parser-primitives";
import type {
  PhiRenderableBlockBase,
  PhiRenderableBlockAnchor,
  PhiRenderableBlockResponsiveSize,
} from "./renderable-block";
import type { PhiBaseLayoutSlotStates } from "../components/layouts/phi-layout-contract";
import { applyPhiLayoutDefaults } from "../helpers/cms-layout-defaults";
import { resolvePhiLayoutDefaults } from "../helpers/cms-layout-defaults";
import { normalizeRenderableBlockAnchor } from "../helpers/renderable-block-anchor";
import { isPhiRecord } from "../helpers/is-record";
import { createPhiConfigReader, type PhiConfigReader } from "../components/widgets/config/strict-config-reader";
import { PHI_SPACING_SCALE_KEYS, type PhiSpacingScaleKey } from "../components/widgets/config/spacing-options";
import { PHI_GRID_COLUMN_COUNTS, isPhiGridColumnCount } from "../constants/grid-columns";
import {
  PHI_CMS_SPLIT_CARD_DEFAULT_RATIO,
  PHI_CMS_SPLIT_CARD_RATIOS,
  PHI_CMS_THREE_COLUMN_DEFAULT_SIDE_SHARE,
  PHI_CMS_THREE_COLUMN_SIDE_SHARES,
  type PhiCmsSplitCardRatio,
  type PhiCmsThreeColumnSideShare,
} from "../constants/cms-layout-proportions";

export type PhiCmsPluginConfigBase = Record<string, unknown>;

// CMS configs are sparse override shapes.
// Parsers normalize them back to the full runtime contract and fill in defaults.
export type PhiCmsRenderableBlockConfigBase = PhiCmsPluginConfigBase & PhiRenderableBlockBase;

// Layout configs add shared composition chrome on top of the renderable block base.
export type PhiCmsLayerBase = PhiCmsRenderableBlockConfigBase & {
  initialSlotStates?: PhiBaseLayoutSlotStates;
  /**
   * The grid line the label column of anything inside this Layout ends at, on the 24-track form grid
   * (LAYOUTING.md, "Form grid"). Line 7 is a quarter of the width.
   *
   * Shared like padding and background rather than the property of one Layout kind, because any Layout
   * can be the one a form or a panel of labelled Controls stands in. It was a kind of its own once --
   * a content Layout with this single extra number -- which bought nothing and cost a second meaning
   * for the word "form", the Widget already being called that.
   */
  labelEnd?: number;
  padding?: CSSProperties["padding"];
  paddingTop?: CSSProperties["paddingTop"];
  paddingRight?: CSSProperties["paddingRight"];
  paddingBottom?: CSSProperties["paddingBottom"];
  paddingLeft?: CSSProperties["paddingLeft"];
};

// Directional layouts extend the shared layer chrome with flow-specific spacing.
export type PhiCmsDirectionalLayoutConfigBase = PhiCmsLayerBase & {
  gap?: CSSProperties["gap"];
  align?: CSSProperties["alignItems"];
  justify?: CSSProperties["justifyContent"];
  wrap?: boolean | CSSProperties["flexWrap"];
};

export type PhiCmsSequentialLayoutConfigBase = PhiCmsLayerBase & {
  gap?: CSSProperties["gap"];
  wrap?: boolean | CSSProperties["flexWrap"];
};

export type PhiCmsPaddingWidgetConfig = {
  padding?: number | string;
  gap?: number | string;
  paddingTop?: number | string;
  paddingRight?: number | string;
  paddingBottom?: number | string;
  paddingLeft?: number | string;
};

type JsonRecord = Record<string, unknown>;

const PHI_LAYOUT_SLOT_STATES = ["expanded", "collapsed", "hidden"] as const;

/** A Layout's starting slot states: a list by slot, gaps allowed, or a record keyed by slot index. */
function readInitialSlotStates(reader: PhiConfigReader): PhiBaseLayoutSlotStates | undefined {
  return reader.value("initialSlotStates", "slot states by slot index", (value) => {
    const isState = (candidate: unknown) =>
      candidate == null || (PHI_LAYOUT_SLOT_STATES as readonly unknown[]).includes(candidate);
    if (Array.isArray(value)) {
      return value.every(isState) ? value as PhiBaseLayoutSlotStates : undefined;
    }
    if (!isPhiRecord(value)) return undefined;
    return Object.entries(value).every(([key, candidate]) =>
      Number.isInteger(Number(key)) && Number(key) >= 0 && isState(candidate))
      ? value as PhiBaseLayoutSlotStates
      : undefined;
  });
}

export function normalizePhiPaddingWidgetConfig(config: unknown): PhiCmsPaddingWidgetConfig | null {
  if (!isPhiRecord(config)) {
    return null;
  }

  const raw = config as Record<string, unknown>;
  const padding = readCssSize(raw.padding);
  const gap = readCssSize(raw.gap);
  const paddingTop = readCssSize(raw.paddingTop);
  const paddingRight = readCssSize(raw.paddingRight);
  const paddingBottom = readCssSize(raw.paddingBottom);
  const paddingLeft = readCssSize(raw.paddingLeft);

  if (
    padding == null &&
    gap == null &&
    paddingTop == null &&
    paddingRight == null &&
    paddingBottom == null &&
    paddingLeft == null
  ) {
    return null;
  }

  return {
    ...(padding == null ? {} : { padding }),
    ...(gap == null ? {} : { gap }),
    ...(paddingTop == null ? {} : { paddingTop }),
    ...(paddingRight == null ? {} : { paddingRight }),
    ...(paddingBottom == null ? {} : { paddingBottom }),
    ...(paddingLeft == null ? {} : { paddingLeft }),
  };
}

export function mergePhiCmsConfigValues<T extends JsonRecord>(
  defaults: Partial<T> | null | undefined,
  override: Partial<T> | null | undefined,
): T | null {
  const next: JsonRecord = {
    ...(isPhiRecord(defaults) ? defaults : {}),
  };

  if (isPhiRecord(override)) {
    for (const [key, value] of Object.entries(override)) {
      if (value !== undefined && value !== null) {
        next[key] = value;
      }
    }
  }

  if (Object.keys(next).length === 0) {
    return null;
  }

  return next as T;
}

export function mergePhiPaddingWidgetConfig(
  base: PhiCmsPaddingWidgetConfig | null | undefined,
  override: PhiCmsPaddingWidgetConfig | null | undefined,
): PhiCmsPaddingWidgetConfig | null {
  return mergePhiCmsConfigValues<PhiCmsPaddingWidgetConfig>(base, override);
}

export type PhiCmsBorderWidgetConfig = {
  borderWidth?: number;
  borderStyle?: Exclude<NonNullable<CSSProperties["borderStyle"]>, undefined> | "none";
  borderColor?: string;
  borderTopLeftRadius?: number | string;
  borderTopRightRadius?: number | string;
  borderBottomLeftRadius?: number | string;
  borderBottomRightRadius?: number | string;
};

export function mergePhiBorderWidgetConfig(
  base: PhiCmsBorderWidgetConfig | null | undefined,
  override: PhiCmsBorderWidgetConfig | null | undefined,
): PhiCmsBorderWidgetConfig | null {
  return mergePhiCmsConfigValues<PhiCmsBorderWidgetConfig>(base, override);
}

export function expandPhiBorderRadiusConfig(value: unknown): PhiCmsBorderWidgetConfig | null {
  const radius = readCssSize(value);
  if (radius == null) {
    return null;
  }

  if (typeof radius === "number") {
    return {
      borderTopLeftRadius: radius,
      borderTopRightRadius: radius,
      borderBottomRightRadius: radius,
      borderBottomLeftRadius: radius,
    };
  }

  const parts: string[] = [];
  let token = "";
  let parenthesisDepth = 0;
  for (const character of radius.trim()) {
    if (character === "(") {
      parenthesisDepth += 1;
    } else if (character === ")") {
      parenthesisDepth -= 1;
      if (parenthesisDepth < 0) {
        return null;
      }
    } else if (character === "/" && parenthesisDepth === 0) {
      return null;
    }

    if (/\s/.test(character) && parenthesisDepth === 0) {
      if (token) {
        parts.push(token);
        token = "";
      }
    } else {
      token += character;
    }
  }
  if (token) {
    parts.push(token);
  }

  if (parenthesisDepth !== 0 || parts.length === 0 || parts.length > 4) {
    return null;
  }

  const [first, second = first, third = first, fourth = second] = parts;
  return {
    borderTopLeftRadius: first,
    borderTopRightRadius: second,
    borderBottomRightRadius: parts.length === 2 ? first : third,
    borderBottomLeftRadius: parts.length === 2 ? second : fourth,
  };
}

export type PhiCmsContentLayoutConfig = PhiCmsLayerBase & {
  size?: PhiRenderableBlockResponsiveSize;
  margin?: CSSProperties["margin"];
  anchor?: PhiRenderableBlockAnchor;
  padding?: CSSProperties["padding"];
  paddingLeft?: CSSProperties["paddingLeft"];
  paddingRight?: CSSProperties["paddingRight"];
  paddingTop?: CSSProperties["paddingTop"];
  paddingBottom?: CSSProperties["paddingBottom"];
};

/**
 * The one thing a form container states that a content container does not: how wide the labels are.
 *
 * Every labelled Control already draws itself as label beside input; what it cannot know is how wide
 * the column is next to the Control above it. The form layout says it once for everything inside,
 * through the same CSS variable the media inspector uses, and that is what turns a stack of labelled
 * Controls into a two-column form.
 */
export type PhiCmsFlexLayoutDistribution = "anchor" | "between" | "around" | "evenly";

export type PhiCmsFlexLayoutConfig = PhiCmsSequentialLayoutConfigBase & {
  /** `content` (default): as tall as the children. `fill`: as tall as the slot, so the vertical anchor has room. */
  height?: PhiCmsFlexVerticalLayoutHeight;
  distribution?: PhiCmsFlexLayoutDistribution;
  verticalSeparators?: boolean;
  separatorBeforeFirst?: boolean;
  separatorSpan?: PhiCssLength;
};

export type PhiCmsFlexVerticalLayoutHeight = "content" | "fill";

export type PhiCmsFlexVerticalLayoutConfig = PhiCmsLayerBase & {
  gap?: CSSProperties["gap"];
  /** `content` (default): as tall as the children. `fill`: the height the slot gives, shared by `distribution`. */
  height?: PhiCmsFlexVerticalLayoutHeight;
  /** How the children share the column's height; `anchor` packs them at the anchor. */
  distribution?: PhiCmsFlexLayoutDistribution;
};

export type PhiCmsStackLayoutConfig = PhiCmsLayerBase & {
  /** `content` (default): as tall as the content. `fill`: as tall as the slot. */
  height?: PhiCmsFlexVerticalLayoutHeight;
  /**
   * The slot the sequence stands on when nothing has moved it yet.
   *
   * It is a starting position and not a steering wheel: a signal, a pager Widget or the Builder's
   * arrows move the sequence from here, and what they set outlives a later change to this value.
   * Steering happens on the `activeSlotKey` and `activeSlotIndex` channels, which is a different
   * thing that happens to share a word.
   */
  defaultActiveSlotKey?: string;
  /**
   * Whether the box holds one slot at a time or all of them at once.
   *
   * `stacked` draws every slot in the same box, one over the next, in slot order. The settings that
   * pick a single slot -- the starting one, the mount policy, the transition -- describe nothing then,
   * and the layout stops reading them.
   */
  slotDisplay?: "single" | "stacked";
  mountPolicy?: PhiCmsMountPolicy;
  slotTransition?: "none" | "fade-over";
  slotTransitionDurationMs?: number;
  slotTransitionEasing?: PhiMotionEasing;
};

export type PhiCmsCarouselLayoutConfig = PhiCmsLayerBase & {
  /** The slot the sequence starts on. See the Stack's, which it works exactly like. */
  defaultActiveSlotKey?: string;
  /** How many slots stand in the window at once. The Stack's window is always one; this one is not. */
  visibleSlots?: number;
  /** Which end of the window the index means, once the window is wider than a slot. */
  windowAnchor?: PhiSequenceAnchor;
  transition?: PhiSequenceTransition;
  transitionDurationMs?: number;
  transitionEasing?: PhiMotionEasing;
  /** A step of the spacing scale between the slots of a window. */
  slotGap?: PhiSpacingScaleKey;
  /** Which of its own controls the Carousel draws. Pager Widgets work regardless of this. */
  controls?: "none" | "arrows" | "dots" | "both";
  loop?: boolean;
  /** Absent or zero means it does not move on its own. */
  autoplayMs?: number;
  /** How many slots beyond the window stay mounted, and so how far ahead their content is ready. */
  lookahead?: number;
};

export type PhiCmsCollapsibleLayoutConfig = PhiCmsLayerBase & {
  anchor?: PhiRenderableBlockAnchor;
  panelMinHeight?: PhiCssLength;
  accordion?: boolean;
  slotTitles?: string[];
  /** The hint behind each panel's title, in slot order like `slotTitles`; an empty one draws none. */
  slotDescriptions?: string[];
  defaultOpenSlotKeys?: string[];
  collapsible?: "header" | "icon" | "disabled";
  ghost?: boolean;
  expandIconPlacement?: "start" | "end";
  collapseSize?: PhiControlSize;
  titleStrong?: boolean;
  headerPadding?: CSSProperties["padding"];
  innerPadding?: CSSProperties["padding"];
};

export type PhiCmsGridLayoutSlotPlacementConfig = {
  slotIndex: number;
  span?: PhiResponsiveValue<number>;
  offset?: PhiResponsiveValue<number>;
};

/**
 * A Grid: how many slots a row holds at each width, and the slots that are wider or indented.
 *
 * `gap` is the distance between slots, across and down; `anchor` places each slot's content in its
 * cell (LAYOUTING.md, "Grid slot placement").
 */
export type PhiCmsGridLayoutConfig = PhiCmsLayerBase & {
  /** `content` (default): as tall as the content. `fill`: as tall as the slot. */
  height?: PhiCmsFlexVerticalLayoutHeight;
  gap?: CSSProperties["gap"];
  anchor?: PhiRenderableBlockAnchor;
  columns?: PhiResponsiveValue<number>;
  slotPlacements?: PhiCmsGridLayoutSlotPlacementConfig[];
};

export type PhiCmsThreeColumnLayoutConfig = PhiCmsDirectionalLayoutConfigBase & {
  balancedSides?: boolean;
  /**
   * What each balanced side takes of the row, in percent (10, 20, 25, 30 or 33); the middle takes the
   * rest. Read only while `balancedSides` holds; a side with a fixed width keeps it. Absent is 25.
   */
  sideShare?: PhiCmsThreeColumnSideShare;
  leftWidth?: PhiCssLength;
  middleWidth?: PhiCssLength;
  rightWidth?: PhiCssLength;
  contentAlign?: CSSProperties["alignItems"];
};

/**
 * Two cards side by side, on the golden ratio unless `ratio` says otherwise. The Layout's Surface is
 * the cards' -- each half draws its edge, corner, depth and pane -- and its Background runs once across
 * both and shows only inside them. What stands in a half sets its own inset; a half has none of its own.
 */
export type PhiCmsSplitCardLayoutConfig = PhiCmsLayerBase & {
  gap?: CSSProperties["gap"];
  /** The ratio the other way round: the left card the larger one. Nothing to swap at `50-50`. */
  swapRatio?: boolean;
  /** The ratio the cards stand in: `golden` (φ, absent), `50-50` or `20-80`. */
  ratio?: PhiCmsSplitCardRatio;
};

/**
 * Children in columns at their own heights: how many columns at each width, the gap between them, and
 * `anchor`, where a child narrower than its column stands in it (inline axis only).
 */
export type PhiCmsMasonryLayoutConfig = PhiCmsLayerBase & {
  columns?: PhiResponsiveValue<number>;
  gap?: CSSProperties["gap"];
  anchor?: PhiRenderableBlockAnchor;
};

function readRenderableBlockAnchorOrPlacement(value: unknown): PhiRenderableBlockAnchor | undefined {
  const normalized = normalizeRenderableBlockAnchor(value);
  if (normalized) {
    return normalized;
  }

  return typeof value === "string" && isPhiAnchorWidgetPlacement(value)
    ? resolvePhiRenderableBlockAnchor(value)
    : undefined;
}

function readLayoutAnchor(reader: PhiConfigReader) {
  return reader.value("anchor", "an anchor or a placement", readRenderableBlockAnchorOrPlacement);
}

function readGridResponsiveCount(
  reader: PhiConfigReader,
  key: string,
  expected: string,
  accepts: (candidate: number) => boolean,
): PhiResponsiveValue<number> | undefined {
  return reader.object(key, (countReader) => {
    const read = (width: "compact" | "medium" | "wide") => countReader.value(width, expected, (candidate) =>
      typeof candidate === "number" && Number.isInteger(candidate) && accepts(candidate) ? candidate : undefined);
    return { compact: read("compact"), medium: read("medium"), wide: read("wide") };
  });
}

const PHI_GRID_MAX_COLUMNS = Math.max(...PHI_GRID_COLUMN_COUNTS);

/*
 * Counted in the Grid's columns, so a span is at most the widest row and an indent one less. Whether
 * they fit the row at a given width is answered where the row is known, by clamping
 * (`resolvePhiGridSlotPlacement`): a Grid whose columns were reduced keeps its stated placements.
 */
function readGridSlotPlacement(reader: PhiConfigReader, slotIndexFromArray: number): PhiCmsGridLayoutSlotPlacementConfig {
  const slotIndex = reader.value("slotIndex", "a slot index", (candidate) =>
    typeof candidate === "number" && Number.isInteger(candidate) && candidate >= 0 ? candidate : undefined,
  ) ?? slotIndexFromArray;
  const span = readGridResponsiveCount(
    reader, "span", `a whole number from 1 to ${PHI_GRID_MAX_COLUMNS}`,
    (candidate) => candidate >= 1 && candidate <= PHI_GRID_MAX_COLUMNS,
  );
  const offset = readGridResponsiveCount(
    reader, "offset", `a whole number from 0 to ${PHI_GRID_MAX_COLUMNS - 1}`,
    (candidate) => candidate >= 0 && candidate < PHI_GRID_MAX_COLUMNS,
  );
  if (!span && !offset) reader.fail("span", "a span or an offset", undefined);
  return { slotIndex, span, offset };
}

/**
 * The fields many Layouts share, read the same way wherever they appear. A label end is a line on the
 * 24-track form grid, so anything outside 2..24 is not a narrower column but a mistake.
 */
function readCssSizeField(reader: PhiConfigReader, key: string) {
  return reader.value(key, "a CSS size", (value) =>
    (typeof value === "number" && Number.isFinite(value)) || typeof value === "string" ? value : undefined);
}

function readLengthField(reader: PhiConfigReader, key: string) {
  return reader.value(key, "a CSS length", (value) => readPhiLengthValue(value) ?? undefined);
}

function readLayoutLabelEnd(reader: PhiConfigReader) {
  return reader.value("labelEnd", "a whole number from 2 to 24", (value) =>
    typeof value === "number" && Number.isInteger(value) && value >= 2 && value <= 24 ? value : undefined);
}

function readLayoutPadding(reader: PhiConfigReader) {
  return {
    padding: readCssSizeField(reader, "padding"),
    paddingLeft: readCssSizeField(reader, "paddingLeft"),
    paddingRight: readCssSizeField(reader, "paddingRight"),
    paddingTop: readCssSizeField(reader, "paddingTop"),
    paddingBottom: readCssSizeField(reader, "paddingBottom"),
  };
}

function readFlexWrap(reader: PhiConfigReader) {
  return reader.value("wrap", "true, false or a flex wrap", (value) =>
    typeof value === "boolean" || value === "nowrap" || value === "wrap" || value === "wrap-reverse"
      ? value as boolean | CSSProperties["flexWrap"]
      : undefined) ?? false;
}

export function parsePhiCmsContentLayoutConfig(
  config: Record<string, unknown>,
): PhiCmsContentLayoutConfig {
  const reader = createPhiConfigReader(config);
  return applyPhiLayoutDefaults(
    {
      ...readRenderableBlockConfig(config),
      /*
       * Geometry is read from `size` alone. A config saying `width` was read here as well, which gave
       * a Module two ways to say one thing and the reader two places to look; flat `width` and its
       * siblings are what a block turns into on its way to CSS, not something a preset writes. The
       * constraints never had the second way at all -- nothing has ever read a flat `maxWidth`.
       */
      size: normalizePhiRenderableBlockResponsiveSize(config.size),
      margin: readCssSizeField(reader, "margin"),
      labelEnd: readLayoutLabelEnd(reader),
      ...readLayoutPadding(reader),
      /*
       * Handed on as the block anchor, like every other Layout's. This one used to be folded into a
       * placement name here, and the renderer then asked the name for its `horizontal` -- a string has
       * none, so a Content Layout anchored left drew centred wherever the parsed config reached it, in
       * preview and live, while the Builder, which hands the object straight through, drew it left.
       */
      anchor: readLayoutAnchor(reader),
    },
    resolvePhiLayoutDefaults("content"),
  );
}


export function parsePhiCmsFlexLayoutConfig(config: Record<string, unknown>): PhiCmsFlexLayoutConfig {
  const reader = createPhiConfigReader(config);
  return applyPhiLayoutDefaults(
    {
      ...readRenderableBlockConfig(config),
      labelEnd: readLayoutLabelEnd(reader),
      initialSlotStates: readInitialSlotStates(reader),
      ...readLayoutPadding(reader),
      gap: readCssSizeField(reader, "gap"),
      verticalSeparators: reader.boolean("verticalSeparators") ?? false,
      separatorBeforeFirst: reader.boolean("separatorBeforeFirst") ?? false,
      separatorSpan: readLengthField(reader, "separatorSpan"),
      anchor: readLayoutAnchor(reader),
      distribution: reader.oneOf("distribution", ["anchor", "between", "around", "evenly"] as const) ?? "anchor",
      height: reader.oneOf("height", ["content", "fill"] as const) ?? "content",
      wrap: readFlexWrap(reader),
    },
    resolvePhiLayoutDefaults("flex"),
  );
}


export function parsePhiCmsFlexVerticalLayoutConfig(
  config: Record<string, unknown>,
): PhiCmsFlexVerticalLayoutConfig {
  const reader = createPhiConfigReader(config);
  return applyPhiLayoutDefaults(
    {
      ...readRenderableBlockConfig(config),
      labelEnd: readLayoutLabelEnd(reader),
      initialSlotStates: readInitialSlotStates(reader),
      ...readLayoutPadding(reader),
      gap: readCssSizeField(reader, "gap"),
      anchor: readLayoutAnchor(reader),
      height: reader.oneOf("height", ["content", "fill"] as const) ?? "content",
      distribution: reader.oneOf("distribution", ["anchor", "between", "around", "evenly"] as const) ?? "anchor",
    },
    resolvePhiLayoutDefaults("verticalflex"),
  );
}


export function parsePhiCmsMasonryLayoutConfig(
  config: Record<string, unknown>,
): PhiCmsMasonryLayoutConfig {
  const reader = createPhiConfigReader(config);
  return applyPhiLayoutDefaults(
    {
      ...readRenderableBlockConfig(config),
      labelEnd: readLayoutLabelEnd(reader),
      ...readLayoutPadding(reader),
      columns: readGridResponsiveCount(reader, "columns", "a Grid column count", isPhiGridColumnCount),
      gap: readCssSizeField(reader, "gap"),
      anchor: readLayoutAnchor(reader),
    },
    resolvePhiLayoutDefaults("masonry"),
  );
}

export function parsePhiCmsStackLayoutConfig(
  config: Record<string, unknown>,
): PhiCmsStackLayoutConfig {
  const reader = createPhiConfigReader(config);
  return applyPhiLayoutDefaults(
    {
      ...readRenderableBlockConfig(config),
      labelEnd: readLayoutLabelEnd(reader),
      padding: readCssSizeField(reader, "padding"),
      defaultActiveSlotKey: reader.string("defaultActiveSlotKey"),
      height: reader.oneOf("height", ["content", "fill"] as const) ?? "content",
      slotDisplay: reader.oneOf("slotDisplay", ["single", "stacked"] as const) ?? "single",
      mountPolicy: readPhiCmsMountPolicy(config.mountPolicy, "remount"),
      slotTransition: reader.oneOf("slotTransition", ["none", "fade-over"] as const) ?? "none",
      // Absent means "whatever the theme does", which is why the fallback is read from the token
      // rather than written here as a number.
      ...(config.slotTransitionDurationMs === undefined ? {} : {
        slotTransitionDurationMs: clampPhiSequenceTransitionMs(config.slotTransitionDurationMs),
      }),
      ...(config.slotTransitionEasing === undefined ? {} : {
        slotTransitionEasing: readPhiMotionEasing(config.slotTransitionEasing, undefined),
      }),
    },
    resolvePhiLayoutDefaults("stack"),
  );
}

/*
 * Read strictly, and say so when a document is wrong.
 *
 * A Carousel whose stored transition is a word nobody knows is a mistake in the document, and a
 * layout that quietly picks something else hides it: the page renders, no error is reported, and the
 * slots simply move in a way nobody wrote. Absent is not wrong -- a key that was never written falls
 * to the layout's defaults, which is a decision rather than a rescue.
 */
function failCarousel(key: string, value: unknown, expected: string): never {
  throw new Error(`Invalid Carousel ${key} ${JSON.stringify(value)}. Expected ${expected}.`);
}

function readCarouselMember<TMember extends string>(
  value: unknown,
  members: readonly TMember[],
  key: string,
): TMember | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string" || !(members as readonly string[]).includes(value)) {
    failCarousel(key, value, `one of ${members.join(", ")}`);
  }
  return value as TMember;
}

function readCarouselCount(value: unknown, key: string, min: number): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < min) {
    failCarousel(key, value, `a whole number of at least ${min}`);
  }
  return value;
}

function readCarouselFlag(value: unknown, key: string): boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "boolean") failCarousel(key, value, "true or false");
  return value;
}

export function parsePhiCmsCarouselLayoutConfig(
  config: Record<string, unknown>,
): PhiCmsCarouselLayoutConfig {
  const visibleSlots = readCarouselCount(config.visibleSlots, "visibleSlots", 1);
  const windowAnchor = readCarouselMember(config.windowAnchor, PHI_SEQUENCE_ANCHORS, "windowAnchor");
  const transition = readCarouselMember(config.transition, PHI_SEQUENCE_TRANSITIONS, "transition");
  const controls = readCarouselMember(config.controls, ["none", "arrows", "dots", "both"] as const, "controls");
  const loop = readCarouselFlag(config.loop, "loop");
  const autoplayMs = readCarouselCount(config.autoplayMs, "autoplayMs", 0);
  const lookahead = readCarouselCount(config.lookahead, "lookahead", 0);
  const slotGap = readCarouselMember(config.slotGap, PHI_SPACING_SCALE_KEYS, "slotGap");

  return applyPhiLayoutDefaults(
    {
      ...readRenderableBlockConfig(config),
      labelEnd: readLayoutLabelEnd(createPhiConfigReader(config)),
      padding: readCssSizeField(createPhiConfigReader(config), "padding"),
      defaultActiveSlotKey: createPhiConfigReader(config).string("defaultActiveSlotKey"),
      ...(visibleSlots === undefined ? {} : { visibleSlots }),
      ...(windowAnchor === undefined ? {} : { windowAnchor }),
      ...(transition === undefined ? {} : { transition }),
      ...(config.transitionDurationMs === undefined || config.transitionDurationMs === null ? {} : {
        transitionDurationMs: clampPhiSequenceTransitionMs(config.transitionDurationMs),
      }),
      ...(config.transitionEasing === undefined ? {} : {
        transitionEasing: readPhiMotionEasing(config.transitionEasing, undefined),
      }),
      ...(slotGap === undefined ? {} : { slotGap }),
      ...(controls === undefined ? {} : { controls }),
      ...(loop === undefined ? {} : { loop }),
      // Zero is how "does not move on its own" is written, so it is the one number below the floor
      // that means something.
      ...(autoplayMs === undefined || autoplayMs === 0
        ? {}
        : { autoplayMs: clampPhiSequenceTransitionMs(autoplayMs) }),
      ...(lookahead === undefined ? {} : { lookahead }),
    },
    resolvePhiLayoutDefaults("carousel"),
  );
}

/** Panel titles or descriptions by slot: texts, an empty one for a slot that has none; trailing empties trimmed. */
function readSlotTexts(reader: PhiConfigReader, key: string): string[] | undefined {
  const texts = reader.value(key, "a list of texts", (value) =>
    Array.isArray(value) && value.every((candidate) => typeof candidate === "string")
      ? (value as string[]).map((candidate) => candidate.trim())
      : undefined);
  if (!texts) return undefined;
  while (texts.length > 0 && !texts[texts.length - 1]) texts.pop();
  return texts.length > 0 ? texts : undefined;
}

export function parsePhiCmsCollapsibleLayoutConfig(
  config: Record<string, unknown>,
): PhiCmsCollapsibleLayoutConfig {
  const reader = createPhiConfigReader(config);
  const defaultOpenSlotKeys = reader.stringList("defaultOpenSlotKeys");
  return applyPhiLayoutDefaults(
    {
      ...readRenderableBlockConfig(config),
      labelEnd: readLayoutLabelEnd(reader),
      initialSlotStates: readInitialSlotStates(reader),
      ...readLayoutPadding(reader),
      anchor: readLayoutAnchor(reader),
      panelMinHeight: readLengthField(reader, "panelMinHeight"),
      accordion: reader.boolean("accordion"),
      slotTitles: readSlotTexts(reader, "slotTitles"),
      slotDescriptions: readSlotTexts(reader, "slotDescriptions"),
      defaultOpenSlotKeys: defaultOpenSlotKeys
        ? [...new Set(defaultOpenSlotKeys.map((key) => key.trim()).filter(Boolean))]
        : undefined,
      collapsible: reader.oneOf("collapsible", ["header", "icon", "disabled"] as const),
      ghost: reader.boolean("ghost"),
      expandIconPlacement: reader.oneOf("expandIconPlacement", ["start", "end"] as const),
      collapseSize: reader.value("collapseSize", "a control size", readPhiControlSize),
      titleStrong: reader.boolean("titleStrong"),
      headerPadding: readCssSizeField(reader, "headerPadding"),
      innerPadding: readCssSizeField(reader, "innerPadding"),
    },
    resolvePhiLayoutDefaults("collapsible"),
  );
}


export function parsePhiCmsGridLayoutConfig(
  config: Record<string, unknown>,
): PhiCmsGridLayoutConfig {
  const reader = createPhiConfigReader(config);
  return applyPhiLayoutDefaults(
    {
      ...readRenderableBlockConfig(config),
      labelEnd: readLayoutLabelEnd(reader),
      ...readLayoutPadding(reader),
      gap: readCssSizeField(reader, "gap"),
      anchor: readLayoutAnchor(reader),
      height: reader.oneOf("height", ["content", "fill"] as const) ?? "content",
      columns: readGridResponsiveCount(reader, "columns", "a Grid column count", isPhiGridColumnCount),
      slotPlacements: reader.list("slotPlacements", readGridSlotPlacement),
    },
    resolvePhiLayoutDefaults("grid"),
  );
}



export function parsePhiCmsThreeColumnLayoutConfig(
  config: Record<string, unknown>,
): PhiCmsThreeColumnLayoutConfig {
  const reader = createPhiConfigReader(config);
  return applyPhiLayoutDefaults(
    {
      ...readRenderableBlockConfig(config),
      labelEnd: readLayoutLabelEnd(reader),
      ...readLayoutPadding(reader),
      balancedSides: reader.boolean("balancedSides") ?? true,
      sideShare: reader.oneOf("sideShare", PHI_CMS_THREE_COLUMN_SIDE_SHARES) ?? PHI_CMS_THREE_COLUMN_DEFAULT_SIDE_SHARE,
      gap: readCssSizeField(reader, "gap"),
      anchor: readLayoutAnchor(reader),
      align: reader.string("align") as CSSProperties["alignItems"] | undefined,
      justify: reader.string("justify") as CSSProperties["justifyContent"] | undefined,
      wrap: readFlexWrap(reader),
      leftWidth: readLengthField(reader, "leftWidth"),
      middleWidth: readLengthField(reader, "middleWidth"),
      rightWidth: readLengthField(reader, "rightWidth"),
      contentAlign: reader.string("contentAlign") as CSSProperties["alignItems"] | undefined,
    },
    resolvePhiLayoutDefaults("threecol"),
  );
}


export function parsePhiCmsSplitCardLayoutConfig(
  config: Record<string, unknown>,
): PhiCmsSplitCardLayoutConfig {
  const reader = createPhiConfigReader(config);
  return applyPhiLayoutDefaults(
    {
      ...readRenderableBlockConfig(config),
      labelEnd: readLayoutLabelEnd(reader),
      gap: readCssSizeField(reader, "gap"),
      swapRatio: reader.boolean("swapRatio"),
      ratio: reader.oneOf("ratio", PHI_CMS_SPLIT_CARD_RATIOS) ?? PHI_CMS_SPLIT_CARD_DEFAULT_RATIO,
      padding: readCssSizeField(reader, "padding"),
      paddingTop: readCssSizeField(reader, "paddingTop"),
      paddingBottom: readCssSizeField(reader, "paddingBottom"),
    },
    resolvePhiLayoutDefaults("split"),
  );
}
