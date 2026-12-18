import { resolvePhiCmsLayoutPluginKey } from "../../constants/cms-layout-type-keys";
import {
  PHI_CMS_CAROUSEL_LAYOUT_SLOTS,
  PHI_CMS_COLLAPSIBLE_LAYOUT_SLOTS,
  PHI_CMS_DEFAULT_LAYOUT_SLOTS,
  PHI_CMS_FLEX_LAYOUT_SLOTS,
  PHI_CMS_FLEX_VERTICAL_LAYOUT_SLOTS,
  PHI_CMS_GRID_LAYOUT_SLOTS,
  PHI_CMS_MASONRY_LAYOUT_SLOTS,
  PHI_CMS_PAGE_REGION_LAYOUT_SLOTS,
  PHI_CMS_SPLIT_LAYOUT_SLOTS,
  PHI_CMS_STACK_LAYOUT_SLOTS,
  PHI_CMS_STRUCTURE_REGION_LAYOUT_SLOTS,
  PHI_CMS_THREE_COLUMN_LAYOUT_SLOTS,
} from "../../constants/cms-layout-types";
import { PHI_CMS_MOUNT_POLICY_FIELD_OPTIONS } from "../../types/cms-mount-policy";
import {
  PHI_MOTION_EASING_FIELD_OPTIONS,
  PHI_SEQUENCE_TRANSITION_MAX_MS,
  PHI_SEQUENCE_TRANSITION_MIN_MS,
  PHI_SEQUENCE_TRANSITION_STEP_MS,
} from "../../helpers/motion";
import {
  PHI_SPLIT_CARD_LAYOUT_CREATION_CONFIG,
  PHI_SPLIT_CARD_LAYOUT_DEFAULTS,
  resolvePhiLayoutDefaults,
} from "../../helpers/cms-layout-defaults";
import { PHI_RENDERABLE_BLOCK_DEFAULT_ANCHOR } from "../../helpers/renderable-block-defaults";
import { PHI_LAYOUT_PADDING_FIELDS } from "../../helpers/layout-padding-field";
import type { PhiCmsLayoutPluginDefinition } from "../../types/cms-plugins";
import type { PhiLayoutKind } from "./phi-layout-contract";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../types/signals";
import { PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS } from "../../constants/core-data-provider-keys";
import { PHI_SPACING_SCALE_KEYS } from "../widgets/config/spacing-options";
import type {
  PhiCmsCarouselLayoutConfig,
  PhiCmsCollapsibleLayoutConfig,
  PhiCmsContentLayoutConfig,
  PhiCmsFlexLayoutConfig,
  PhiCmsFlexVerticalLayoutConfig,
  PhiCmsGridLayoutConfig,
  PhiCmsMasonryLayoutConfig,
  PhiCmsSplitCardLayoutConfig,
  PhiCmsStackLayoutConfig,
  PhiCmsThreeColumnLayoutConfig,
} from "../../types/cms-config";

const PHI_COLLAPSIBLE_SLOT_OPTIONS = PHI_CMS_COLLAPSIBLE_LAYOUT_SLOTS.map((slot) => ({
  value: slot.key,
  label: slot.label,
}));

/*
 * What a kind's slots do when nobody has said otherwise.
 *
 * Stated per kind rather than once, because it is a property of the kind: a column centres and starts
 * at the top, a row runs from the left at middle height, a content wrapper centres both ways. A kind
 * that states none keeps "no anchor", which stretches -- not stating a default and defaulting to the
 * middle are different things.
 */
const PHI_CONTENT_LAYOUT_DEFAULT_ANCHOR = {
  horizontal: "center",
  vertical: "middle",
} as const;

const PHI_FLEX_LAYOUT_DEFAULT_ANCHOR = {
  horizontal: "left",
  vertical: "middle",
} as const;

const PHI_FLEX_LAYOUT_DISTRIBUTION_OPTIONS = [
  { value: "anchor", label: "Anchor" },
  { value: "between", label: "Between" },
  { value: "around", label: "Around" },
  { value: "evenly", label: "Evenly" },
] as const;

const PHI_LAYOUT_HEIGHT_OPTIONS = [
  { value: "content", label: "Content" },
  { value: "fill", label: "Fill" },
] as const;

const PHI_FLEX_VERTICAL_LAYOUT_DEFAULT_ANCHOR = {
  horizontal: "center",
  vertical: "top",
} as const;

/*
 * The middle four kinds draw when nobody has said otherwise.
 *
 * They drew it already -- a Stack, a Carousel, a Split Card and a three-column Layout all centre a slot
 * that states no anchor -- but the middle was reached inside the anchored overlay, by an expression that
 * ran when the anchor was absent. A default nobody declares is a default nobody can read, in the picker
 * or in the Inspector, so it is stated here with the others. No pixel moves; the same centre now has an
 * author.
 */
const PHI_CENTRED_SLOT_DEFAULT_ANCHOR = {
  horizontal: "center",
  vertical: "middle",
} as const;

export const PHI_CONTENT_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("content"),
  typeKey: "content",
  slotSizePolicy: "fill-inline",
  title: "Content",
  description: "Neutral full-width content wrapper with a single default slot.",
  category: "structure",
  iconName: "content",
  defaultAnchor: PHI_CONTENT_LAYOUT_DEFAULT_ANCHOR,
  defaultConfig: resolvePhiLayoutDefaults("content"),
  fields: [...PHI_LAYOUT_PADDING_FIELDS],
  slots: [...PHI_CMS_DEFAULT_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiCmsContentLayoutConfig>;

export const PHI_FLEX_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("flex"),
  typeKey: "flex",
  // Content height unless the row says `fill`: then it is as tall as its slot, so its children's
  // vertical anchor has room (LAYOUTING.md, "Sizing and nesting").
  slotSizePolicy: { configField: "height", byValue: { fill: "fill" }, otherwise: "fill-inline" },
  title: "Flex",
  description: "Sequential slot layout, laid out in a row.",
  category: "structure",
  iconName: "flex",
  defaultAnchor: PHI_FLEX_LAYOUT_DEFAULT_ANCHOR,
  defaultConfig: resolvePhiLayoutDefaults("flex"),
  fields: [
    ...PHI_LAYOUT_PADDING_FIELDS,
    {
      key: "height",
      type: "choice",
      label: "Height",
      options: [...PHI_LAYOUT_HEIGHT_OPTIONS],
    },
    {
      key: "distribution",
      type: "choice",
      label: "Distribution",
      options: [...PHI_FLEX_LAYOUT_DISTRIBUTION_OPTIONS],
    },
    { key: "wrap", type: "boolean", label: "Wrap" },
    { key: "verticalSeparators", type: "boolean", label: "Vertical separators" },
    { key: "separatorBeforeFirst", type: "boolean", label: "Separator before first" },
    { key: "separatorSpan", type: "length", label: "Separator span", min: 0 },
  ],
  slots: [...PHI_CMS_FLEX_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiCmsFlexLayoutConfig>;

export const PHI_FLEX_VERTICAL_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("flex-vertical"),
  typeKey: "flex-vertical",
  // Content height unless the column says `fill`: then it takes the height its slot gives, so its
  // `distribution` has room to work in (LAYOUTING.md, "Sizing and nesting").
  slotSizePolicy: { configField: "height", byValue: { fill: "fill" }, otherwise: "fill-inline" },
  title: "Flex Vertical",
  description: "Sequential slot layout, laid out in a column.",
  category: "structure",
  iconName: "vertical",
  defaultAnchor: PHI_FLEX_VERTICAL_LAYOUT_DEFAULT_ANCHOR,
  defaultConfig: resolvePhiLayoutDefaults("verticalflex"),
  fields: [
    ...PHI_LAYOUT_PADDING_FIELDS,
    {
      key: "height",
      type: "choice",
      label: "Height",
      options: [...PHI_LAYOUT_HEIGHT_OPTIONS],
    },
    {
      key: "distribution",
      type: "choice",
      label: "Distribution",
      options: [...PHI_FLEX_LAYOUT_DISTRIBUTION_OPTIONS],
    },
  ],
  slots: [...PHI_CMS_FLEX_VERTICAL_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiCmsFlexVerticalLayoutConfig>;

export const PHI_COLLAPSIBLE_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("collapsible"),
  typeKey: "collapsible",
  translatesOwnText: true,
  slotSizePolicy: "fill-inline",
  slotPositions: "fixed",
  title: "Collapsible",
  description: "Sequential multi-section layout with one collapsible header per slot.",
  category: "structure",
  iconName: "collapse",
  defaultAnchor: PHI_RENDERABLE_BLOCK_DEFAULT_ANCHOR,
  defaultConfig: resolvePhiLayoutDefaults("collapsible"),
  fields: [
    ...PHI_LAYOUT_PADDING_FIELDS,
    {
      key: "defaultOpenSlotKeys",
      type: "choice",
      mode: "multiple",
      valueType: "string[]",
      label: "Default Open Slots",
      options: PHI_COLLAPSIBLE_SLOT_OPTIONS,
    },
    { key: "panelMinHeight", type: "length", label: "Panel Min Height", min: 0 },
    { key: "slotDescriptions", type: "slot-texts", label: "Panel Descriptions" },
    { key: "accordion", type: "boolean", label: "Accordion" },
    /*
     * The inside, and only the inside: whether the panels are separate objects -- their own ground, a
     * rule between them -- or a flat list. The outline around the whole thing is the Layout box's, and
     * `borderSource` is where that is decided, for every Layout at once.
     */
    { key: "ghost", type: "boolean", label: "Ghost" },
    {
      key: "collapsible",
      type: "choice",
      label: "Toggle Area",
      options: [
        { value: "header", label: "Header" },
        { value: "icon", label: "Icon" },
        { value: "disabled", label: "Disabled" },
      ],
    },
    {
      key: "expandIconPlacement",
      type: "choice",
      label: "Icon Position",
      options: [
        { value: "start", label: "Start" },
        { value: "end", label: "End" },
      ],
    },
    {
      key: "collapseSize",
      type: "choice",
      label: "Size",
      options: [
        { value: "small", label: "Small" },
        { value: "medium", label: "Medium" },
        { value: "large", label: "Large" },
      ],
    },
    { key: "titleStrong", type: "boolean", label: "Strong Titles" },
    {
      key: "headerPadding",
      type: "choice",
      label: "Header Padding",
      optionsProvider: { providerKey: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.spacingScale },
    },
    {
      key: "innerPadding",
      type: "choice",
      label: "Inner Padding",
      optionsProvider: { providerKey: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.spacingScale },
    },
  ],
  runtimeSignals: {
    emits: [
      { id: "openSlotKeys", action: "change", valueType: "string[]" },
      { id: "activeSlotKey", action: "change", valueType: "string" },
    ],
    listens: [
      { id: "openSlotKeys", channel: "openSlotKeys", action: "change", valueType: "string[]" },
      { id: "activeSlotKey", channel: "activeSlotKey", action: "change", valueType: "string" },
      { id: "activeSlotIndex", channel: "activeSlotIndex", action: "change", valueType: "number" },
      { id: "slotToggle", channel: "slot", action: "toggle", valueType: "string" },
      { id: "slotOpen", channel: "slot", action: "open", valueType: "string" },
      { id: "slotClose", channel: "slot", action: "close", valueType: "string" },
    ],
  },
  slots: [...PHI_CMS_COLLAPSIBLE_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiCmsCollapsibleLayoutConfig>;

/**
 * The slots a sequence can start on, as a list to pick from rather than a key to type.
 *
 * A sequence declares its slots up front, so the choice is known before anybody authors anything --
 * and a mistyped key used to resolve silently to the first slot, which looked like the field being
 * ignored. The list names every declared slot, filled or not, because the starting slot is a
 * position and not a child.
 */
function buildPhiSequenceStartSlotField(
  slots: readonly { key: string; label: string }[],
) {
  return {
    key: "defaultActiveSlotKey",
    type: "choice",
    label: "Start Slot",
    options: slots.map((slot) => ({ value: slot.key, label: slot.label })),
  } as const;
}

/**
 * Hidden once the Stack draws every slot at once.
 *
 * Each of these settings answers a question a pile does not ask -- which slot starts, what happens to
 * the ones nobody is looking at, how the box gets from one to the next. Left on screen they would read
 * as broken rather than as inapplicable.
 */
const PHI_STACK_SINGLE_SLOT_FIELD_VISIBILITY = {
  field: "slotDisplay",
  notEquals: "stacked",
} as const;

export const PHI_STACK_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("stack"),
  typeKey: "stack",
  defaultAnchor: PHI_CENTRED_SLOT_DEFAULT_ANCHOR,
  // Content height unless the Stack says `fill`: then its layers stand in the whole slot height.
  slotSizePolicy: { configField: "height", byValue: { fill: "fill" }, otherwise: "fill-inline" },
  title: "Stack",
  description: "Single-active-slot layout for tabbed or step-like sections.",
  category: "structure",
  iconName: "stack",
  defaultConfig: resolvePhiLayoutDefaults("stack"),
  fields: [
    ...PHI_LAYOUT_PADDING_FIELDS,
    {
      key: "height",
      type: "choice",
      label: "Height",
      options: [...PHI_LAYOUT_HEIGHT_OPTIONS],
    },
    {
      /*
       * Whether the Stack is a sequence or a pile.
       *
       * `single` is what a Stack has always been: one slot stands in the box and the rest wait. `stacked`
       * draws every slot in that same box, one over the next, which is a ground for anything that wants
       * layers -- a caption over a picture, and later an animation Widget that moves them against each
       * other. Everything below this field answers "which single slot", so a pile leaves them behind.
       */
      key: "slotDisplay",
      type: "choice",
      label: "Display",
      options: [
        { value: "single", label: "Single" },
        { value: "stacked", label: "Stacked" },
      ],
    },
    {
      ...buildPhiSequenceStartSlotField(PHI_CMS_STACK_LAYOUT_SLOTS),
      visibleWhen: PHI_STACK_SINGLE_SLOT_FIELD_VISIBILITY,
    },
    {
      key: "mountPolicy",
      type: "choice",
      label: "Mounting",
      options: [...PHI_CMS_MOUNT_POLICY_FIELD_OPTIONS],
      visibleWhen: PHI_STACK_SINGLE_SLOT_FIELD_VISIBILITY,
    },
    {
      key: "slotTransition",
      type: "choice",
      label: "Transition",
      options: [
        { value: "none", label: "None" },
        { value: "fade-over", label: "Fade over" },
      ],
      visibleWhen: PHI_STACK_SINGLE_SLOT_FIELD_VISIBILITY,
    },
    {
      key: "slotTransitionDurationMs",
      type: "number",
      label: "Duration",
      min: PHI_SEQUENCE_TRANSITION_MIN_MS,
      max: PHI_SEQUENCE_TRANSITION_MAX_MS,
      step: PHI_SEQUENCE_TRANSITION_STEP_MS,
      prefix: "ms",
      visibleWhen: PHI_STACK_SINGLE_SLOT_FIELD_VISIBILITY,
    },
    {
      key: "slotTransitionEasing",
      type: "choice",
      label: "Easing",
      options: [...PHI_MOTION_EASING_FIELD_OPTIONS],
      visibleWhen: PHI_STACK_SINGLE_SLOT_FIELD_VISIBILITY,
    },
  ],
  runtimeSignals: {
    emits: [
      {
        id: "stackMeta",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.stackMeta,
      },
    ],
    listens: [
      { id: "stackMeta", channel: "stackMeta", action: "activate", valueType: "none" },
      { id: "activeSlotIndex", channel: "activeSlotIndex", action: "change", valueType: "number" },
      { id: "activeSlotKey", channel: "activeSlotKey", action: "change", valueType: "string" },
    ],
  },
  slots: [...PHI_CMS_STACK_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiCmsStackLayoutConfig>;

export const PHI_CAROUSEL_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("carousel"),
  typeKey: "carousel",
  defaultAnchor: PHI_CENTRED_SLOT_DEFAULT_ANCHOR,
  slotSizePolicy: "fill-inline",
  title: "Carousel",
  description: "A run of slots shown a few at a time, moving on their own or on a signal.",
  category: "structure",
  iconName: "carousel",
  defaultConfig: resolvePhiLayoutDefaults("carousel"),
  fields: [
    ...PHI_LAYOUT_PADDING_FIELDS,
    buildPhiSequenceStartSlotField(PHI_CMS_CAROUSEL_LAYOUT_SLOTS),
    { key: "visibleSlots", type: "number", label: "Visible Slots", min: 1, max: PHI_CMS_CAROUSEL_LAYOUT_SLOTS.length },
    {
      key: "windowAnchor",
      type: "choice",
      label: "Window Anchor",
      options: [
        { value: "start", label: "Leading edge" },
        { value: "center", label: "Centre" },
      ],
    },
    {
      key: "transition",
      type: "choice",
      label: "Transition",
      options: [
        { value: "none", label: "None" },
        { value: "fade", label: "Fade" },
        { value: "slide", label: "Slide" },
        { value: "diagonal", label: "Diagonal" },
      ],
    },
    {
      key: "transitionDurationMs",
      type: "number",
      label: "Duration",
      min: PHI_SEQUENCE_TRANSITION_MIN_MS,
      max: PHI_SEQUENCE_TRANSITION_MAX_MS,
      step: PHI_SEQUENCE_TRANSITION_STEP_MS,
      prefix: "ms",
    },
    {
      key: "transitionEasing",
      type: "choice",
      label: "Easing",
      options: [...PHI_MOTION_EASING_FIELD_OPTIONS],
    },
    {
      key: "slotGap",
      type: "choice",
      label: "Slot Gap",
      options: PHI_SPACING_SCALE_KEYS.map((key) => ({ value: key, label: key })),
    },
    {
      key: "controls",
      type: "choice",
      label: "Controls",
      options: [
        { value: "arrows", label: "Arrows" },
        { value: "dots", label: "Dots" },
        { value: "both", label: "Arrows and dots" },
        { value: "none", label: "None" },
      ],
    },
    { key: "loop", type: "boolean", label: "Wrap Around" },
    {
      // Zero is the one value below the floor that means something: it does not move on its own.
      key: "autoplayMs",
      type: "number",
      label: "Autoplay",
      min: 0,
      max: PHI_SEQUENCE_TRANSITION_MAX_MS,
      step: PHI_SEQUENCE_TRANSITION_STEP_MS,
      prefix: "ms",
    },
    { key: "lookahead", type: "number", label: "Mount Ahead", min: 0 },
    /*
     * No mounting setting, deliberately. The window already decides what exists, and a Carousel that
     * dropped a slot the moment it left the window would re-run its content every time somebody
     * stepped back past it. It is fixed to `lazy-keep`.
     */
  ],
  runtimeSignals: {
    emits: [
      {
        id: "stackMeta",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.stackMeta,
      },
    ],
    listens: [
      { id: "stackMeta", channel: "stackMeta", action: "activate", valueType: "none" },
      { id: "activeSlotIndex", channel: "activeSlotIndex", action: "change", valueType: "number" },
      { id: "activeSlotKey", channel: "activeSlotKey", action: "change", valueType: "string" },
    ],
  },
  slots: [...PHI_CMS_CAROUSEL_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiCmsCarouselLayoutConfig>;

export const PHI_GRID_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("grid"),
  typeKey: "grid",
  /*
   * As wide as its slot, as tall as its rows. A Grid is content in flow: filling the block axis as well
   * let a vertical stack share its height out among the Grids in it, and each one, held to its share,
   * spilled its rows over the next section. A Grid that says `height: "fill"` takes its slot's height
   * deliberately; its rows stay as tall as their content.
   */
  slotSizePolicy: { configField: "height", byValue: { fill: "fill" }, otherwise: "fill-inline" },
  title: "Grid",
  description: "Slots in rows, as many to a row as the Grid's own width allows.",
  category: "structure",
  iconName: "grid",
  defaultConfig: resolvePhiLayoutDefaults("grid"),
  fields: [
    /*
     * The gap is the Paddings panel's, between the slots across and down; a second field for it here
     * and a third for the distance across alone said one thing three times.
     */
    ...PHI_LAYOUT_PADDING_FIELDS,
    {
      key: "height",
      type: "choice",
      label: "Height",
      options: [...PHI_LAYOUT_HEIGHT_OPTIONS],
    },
    /* How many slots a row holds at each width, and the slots that are wider or indented. */
    { key: "columns", type: "grid-placement", label: "Columns" },
  ],
  slots: [...PHI_CMS_GRID_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiCmsGridLayoutConfig>;

export const PHI_MASONRY_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("masonry"),
  typeKey: "masonry",
  slotSizePolicy: "fill-inline",
  title: "Masonry",
  description: "Slots in columns at their own heights, without rows.",
  category: "structure",
  iconName: "masonry",
  defaultConfig: resolvePhiLayoutDefaults("masonry"),
  fields: [
    ...PHI_LAYOUT_PADDING_FIELDS,
    /* How many columns at each width; the gap between them is the Paddings panel's. */
    { key: "columns", type: "column-count", label: "Columns" },
  ],
  slots: [...PHI_CMS_MASONRY_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiCmsMasonryLayoutConfig>;

export const PHI_SPLIT_CARD_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("split-card"),
  typeKey: "split-card",
  defaultAnchor: PHI_CENTRED_SLOT_DEFAULT_ANCHOR,
  slotSizePolicy: "fill-inline",
  title: "Split Card",
  description: "Two cards side by side, one Surface for both.",
  category: "structure",
  iconName: "split-card",
  defaultConfig: { ...PHI_SPLIT_CARD_LAYOUT_DEFAULTS },
  // The cards are the creation's, not a default: "None" in the Surface section has to stay none.
  creationConfig: { ...PHI_SPLIT_CARD_LAYOUT_CREATION_CONFIG },
  // The outer inset and the gap between the cards are the Paddings panel's; the rest is the Surface.
  fields: [
    /*
     * Above the switch, not under it: the switch goes at 50/50, which has no larger card to swap, and a
     * picker under it would move up a row the moment that is chosen. φ is the default and stores nothing.
     */
    {
      key: "ratio",
      type: "choice",
      label: "Ratio",
      presentation: "segmented",
      emptyOption: { value: "golden", label: "φ" },
      options: [
        { value: "50-50", label: "50/50" },
        { value: "20-80", label: "20/80" },
      ],
    },
    {
      key: "swapRatio",
      type: "boolean",
      label: "Swap ratio",
      visibleWhen: { field: "ratio", notEquals: "50-50" },
    },
    ...PHI_LAYOUT_PADDING_FIELDS,
  ],
  slots: [...PHI_CMS_SPLIT_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiCmsSplitCardLayoutConfig>;

export const PHI_THREE_COLUMN_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("three-column"),
  typeKey: "three-column",
  defaultAnchor: PHI_CENTRED_SLOT_DEFAULT_ANCHOR,
  slotSizePolicy: "fill-inline",
  title: "Three Column",
  description: "Fixed left, middle and right slots.",
  category: "structure",
  iconName: "three-column",
  defaultConfig: resolvePhiLayoutDefaults("threecol"),
  fields: [
    ...PHI_LAYOUT_PADDING_FIELDS,
    { key: "balancedSides", type: "boolean", label: "Balanced Sides" },
    /*
     * What each balanced side takes of the row; the middle takes the rest. 25 % is the default and stores
     * nothing (`constants/cms-layout-proportions.ts`). A side with a fixed width below keeps it.
     */
    {
      key: "sideShare",
      type: "choice",
      valueType: "number",
      label: "Side Width",
      visibleWhen: { field: "balancedSides", equals: true },
      emptyOption: { value: "default", label: "25 %", separator: "after" },
      options: [
        { value: 10, label: "10 %" },
        { value: 15, label: "15 %" },
        { value: 20, label: "20 %" },
        { value: 30, label: "30 %" },
        { value: 33, label: "33 % (equal columns)" },
      ],
    },
    { key: "leftWidth", type: "length", label: "Left Width", min: 0 },
    { key: "middleWidth", type: "length", label: "Middle Width", min: 0 },
    { key: "rightWidth", type: "length", label: "Right Width", min: 0 },
  ],
  slots: [...PHI_CMS_THREE_COLUMN_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiCmsThreeColumnLayoutConfig>;

type PhiInternalRegionLayoutConfig = Record<string, never>;

export const PHI_STRUCTURE_REGION_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("structure-region"),
  typeKey: "structure-region",
  slotSizePolicy: "fill",
  title: "Structure Region",
  description: "Preview shell layout for dev structure editing.",
  category: "workspace",
  iconName: "structure-region",
  fields: [],
  slots: [...PHI_CMS_STRUCTURE_REGION_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiInternalRegionLayoutConfig>;

export const PHI_PAGE_REGION_LAYOUT_DEFINITION = {
  kind: "layout",
  pluginKey: resolvePhiCmsLayoutPluginKey("page-region"),
  typeKey: "page-region",
  slotSizePolicy: "fill",
  title: "Page Region",
  description: "Preview page layout for dev page editing.",
  category: "workspace",
  iconName: "content",
  fields: [],
  slots: [...PHI_CMS_PAGE_REGION_LAYOUT_SLOTS],
} satisfies PhiCmsLayoutPluginDefinition<PhiInternalRegionLayoutConfig>;

export const PHI_CORE_LAYOUT_DEFINITIONS = [
  PHI_CONTENT_LAYOUT_DEFINITION,
  PHI_FLEX_LAYOUT_DEFINITION,
  PHI_FLEX_VERTICAL_LAYOUT_DEFINITION,
  PHI_COLLAPSIBLE_LAYOUT_DEFINITION,
  PHI_STACK_LAYOUT_DEFINITION,
  PHI_CAROUSEL_LAYOUT_DEFINITION,
  PHI_GRID_LAYOUT_DEFINITION,
  PHI_MASONRY_LAYOUT_DEFINITION,
  PHI_SPLIT_CARD_LAYOUT_DEFINITION,
  PHI_THREE_COLUMN_LAYOUT_DEFINITION,
  PHI_STRUCTURE_REGION_LAYOUT_DEFINITION,
  PHI_PAGE_REGION_LAYOUT_DEFINITION,
] as const;

/*
 * Which Core family each Core Layout belongs to.
 *
 * A family is how Core's own Layouts share defaults, creation presets and base CSS
 * (`data-layout-kind`); it is not part of the Layout contract, so a Module's Layout has none. Presets
 * name the family in `creationPreset`, and `validate-layout-contracts` holds them to this pairing.
 */
export const PHI_CORE_LAYOUT_KIND_BY_TYPE_KEY: Readonly<Record<string, PhiLayoutKind>> = {
  [PHI_CAROUSEL_LAYOUT_DEFINITION.typeKey]: "carousel",
  [PHI_COLLAPSIBLE_LAYOUT_DEFINITION.typeKey]: "collapsible",
  [PHI_CONTENT_LAYOUT_DEFINITION.typeKey]: "content",
  [PHI_FLEX_LAYOUT_DEFINITION.typeKey]: "flex",
  [PHI_FLEX_VERTICAL_LAYOUT_DEFINITION.typeKey]: "verticalflex",
  [PHI_GRID_LAYOUT_DEFINITION.typeKey]: "grid",
  [PHI_MASONRY_LAYOUT_DEFINITION.typeKey]: "masonry",
  [PHI_SPLIT_CARD_LAYOUT_DEFINITION.typeKey]: "split",
  [PHI_STACK_LAYOUT_DEFINITION.typeKey]: "stack",
  [PHI_THREE_COLUMN_LAYOUT_DEFINITION.typeKey]: "threecol",
};
