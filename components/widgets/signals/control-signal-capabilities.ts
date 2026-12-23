import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  type PhiSignalPluginMeta,
} from "../../../types/signals";

const PHI_CONTROL_SET_VALUE_SIGNAL = {
  id: "change",
  channel: "value",
  action: "change",
} as const;

/**
 * Enabling a Control from a signal.
 *
 * Only the subcontrol form is declared here. A Control is a renderable block, and every renderable
 * block already receives `enabled/change` at its own address through
 * `PHI_RENDERABLE_BLOCK_RECEIVE_BINDINGS`; a Control naming it again would say the same thing twice
 * about one endpoint. A subcontrol has an address of its own and inherits nothing, so it says it.
 */
const PHI_CONTROL_SET_ENABLED_SIGNAL = {
  id: "enabled",
  channel: "enabled",
  action: "change",
  valueType: "boolean",
} as const;

const PHI_SUBCONTROL_SET_ENABLED_SIGNAL = {
  ...PHI_CONTROL_SET_ENABLED_SIGNAL,
  target: "subcontrol",
} as const;

const PHI_CONTROL_CLEAR_SIGNAL = {
  id: "clear",
  channel: "value",
  action: "clear",
  valueType: "none",
} as const;

const PHI_CONTROL_FOCUS_SIGNALS = {
  emits: [
    { id: "focus", action: "change", valueType: "boolean" },
    { id: "blur", action: "change", valueType: "boolean" },
  ],
  listens: [
    { id: "focused", channel: "focused", action: "change", valueType: "boolean" },
  ],
} satisfies PhiSignalPluginMeta;

export const PHI_COMMAND_CONTROL_SIGNALS = {
  emits: [
    { id: "command", action: "activate", valueType: "string", target: "subcontrol" },
  ],
  listens: [
    PHI_SUBCONTROL_SET_ENABLED_SIGNAL,
    { id: "loading", channel: "loading", action: "change", valueType: "boolean", target: "subcontrol" },
    { id: "visibility", channel: "visibility", action: "change", valueType: "boolean", target: "subcontrol" },
    { id: "badgeText", channel: "badge", action: "change", valueType: "string", target: "subcontrol" },
    { id: "badgeCount", channel: "badge", action: "change", valueType: "number", target: "subcontrol" },
    { id: "icon", channel: "icon", action: "change", valueType: "icon", target: "subcontrol" },
    { id: "label", channel: "label", action: "change", valueType: "string", target: "subcontrol" },
    /*
     * What the button's tooltip says, for a command whose meaning moves with state -- Undo naming the
     * step it would take back. The tooltip a button was placed with stands until a value arrives.
     */
    { id: "tooltip", channel: "tooltip", action: "change", valueType: "string", target: "subcontrol" },
  ],
} satisfies PhiSignalPluginMeta;

const PHI_CONTROL_BADGE_SIGNALS = {
  listens: [
    { id: "badgeText", channel: "badge", action: "change", valueType: "string" },
    { id: "badgeCount", channel: "badge", action: "change", valueType: "number" },
  ],
} satisfies Pick<PhiSignalPluginMeta, "listens">;

export const PHI_BUTTON_CONTROL_SIGNALS = {
  emits: [
    { id: "activate", action: "activate", valueType: "none" },
    { id: "command", action: "activate", valueType: "string" },
    { id: "toggle", action: "toggle", valueType: "none" },
  ],
  listens: [
    ...PHI_CONTROL_BADGE_SIGNALS.listens,
  ],
} satisfies PhiSignalPluginMeta;

/**
 * What a Card answers and what it says. Its box -- size, visibility, enabled -- is the frame's, as for
 * every block; these are the card's own: its words and its figure from a Controller, the figure's wait,
 * the highlight that marks the card that is current, and the action button pressed.
 */
export const PHI_CARD_SIGNALS = {
  emits: [
    { id: "activate", action: "activate", valueType: "none" },
  ],
  listens: [
    { id: "value", channel: "value", action: "change", valueType: "string" },
    { id: "loading", channel: "loading", action: "change", valueType: "boolean" },
    { id: "eyebrow", channel: "eyebrow", action: "change", valueType: "string" },
    { id: "title", channel: "title", action: "change", valueType: "string" },
    { id: "description", channel: "description", action: "change", valueType: "string" },
    { id: "meta", channel: "meta", action: "change", valueType: "string" },
    { id: "highlight", channel: "highlight", action: "change", valueType: "boolean" },
    { id: "badge", channel: "badge", action: "change", valueType: "string" },
    /*
     * A plan's prices, for a Controller that knows them better than the page does -- by the reader's
     * country, say -- and the period a switch on the page shows (`monthly` or `yearly`).
     */
    { id: "price", channel: "price", action: "change", valueType: "string" },
    { id: "pricePeriod", channel: "pricePeriod", action: "change", valueType: "string" },
    { id: "priceYearly", channel: "priceYearly", action: "change", valueType: "string" },
    { id: "pricePeriodYearly", channel: "pricePeriodYearly", action: "change", valueType: "string" },
    { id: "priceReference", channel: "priceReference", action: "change", valueType: "string" },
    { id: "billingPeriod", channel: "billingPeriod", action: "change", valueType: "string" },
  ],
} satisfies PhiSignalPluginMeta;

export const PHI_TEXT_CONTROL_SIGNALS = {
  emits: [
    { id: "change", action: "change", valueType: "string" },
    { id: "submit", action: "activate", valueType: "none" },
    { id: "clear", action: "clear", valueType: "none" },
    ...PHI_CONTROL_FOCUS_SIGNALS.emits,
  ],
  listens: [
    { ...PHI_CONTROL_SET_VALUE_SIGNAL, channel: "text", valueType: "string" },
    { ...PHI_CONTROL_CLEAR_SIGNAL, channel: "text" },
    ...PHI_CONTROL_FOCUS_SIGNALS.listens,
  ],
} satisfies PhiSignalPluginMeta;

export const PHI_PATH_CONTROL_SIGNALS = {
  emits: [
    { id: "change", action: "change", valueType: "path" },
    ...PHI_CONTROL_FOCUS_SIGNALS.emits,
  ],
  listens: [
    { ...PHI_CONTROL_SET_VALUE_SIGNAL, channel: "path", valueType: "path" },
    { ...PHI_CONTROL_CLEAR_SIGNAL, channel: "path" },
  ],
} satisfies PhiSignalPluginMeta;

export const PHI_COLOR_CONTROL_SIGNALS = {
  emits: [
    { id: "change", action: "change", valueType: "color" },
  ],
  listens: [
    { ...PHI_CONTROL_SET_VALUE_SIGNAL, channel: "color", valueType: "color" },
    { ...PHI_CONTROL_CLEAR_SIGNAL, channel: "color" },
  ],
} satisfies PhiSignalPluginMeta;

export const PHI_NUMBER_CONTROL_SIGNALS = {
  emits: [
    { id: "change", action: "change", valueType: "number" },
  ],
  listens: [
    { ...PHI_CONTROL_SET_VALUE_SIGNAL, channel: "number", valueType: "number" },
    { ...PHI_CONTROL_CLEAR_SIGNAL, channel: "number" },
  ],
} satisfies PhiSignalPluginMeta;

/*
 * The channel is named for the Control, not for its value type: `size/change` is the size of the block
 * itself, which every renderable block receives (`PHI_RENDERABLE_BLOCK_RECEIVE_BINDINGS`), so a Dimension
 * listening on it would have said twice that it takes a size -- once for its box, once for its value --
 * and its endpoint was refused as soon as one was placed.
 */
export const PHI_DIMENSION_CONTROL_SIGNALS = {
  emits: [
    { id: "change", action: "change", valueType: "size" },
  ],
  listens: [
    { ...PHI_CONTROL_SET_VALUE_SIGNAL, channel: "dimension", valueType: "size" },
    { ...PHI_CONTROL_CLEAR_SIGNAL, channel: "dimension" },
  ],
} satisfies PhiSignalPluginMeta;

export const PHI_LENGTH_CONTROL_SIGNALS = {
  emits: [
    { id: "change", action: "change", valueType: "length" },
  ],
  listens: [
    { ...PHI_CONTROL_SET_VALUE_SIGNAL, channel: "length", valueType: "length" },
    { ...PHI_CONTROL_CLEAR_SIGNAL, channel: "length" },
  ],
} satisfies PhiSignalPluginMeta;

export const PHI_PAGINATION_CONTROL_SIGNALS = {
  emits: [
    {
      id: "change",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.pagination,
    },
  ],
  listens: [
    {
      ...PHI_CONTROL_SET_VALUE_SIGNAL,
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.pagination,
    },
    PHI_CONTROL_CLEAR_SIGNAL,
  ],
} satisfies PhiSignalPluginMeta;

export const PHI_BOOLEAN_CONTROL_SIGNALS = {
  emits: [
    { id: "change", action: "change", valueType: "boolean" },
  ],
  listens: [
    { ...PHI_CONTROL_SET_VALUE_SIGNAL, valueType: "boolean" },
    { id: "toggle", channel: "value", action: "toggle", valueType: "none" },
  ],
} satisfies PhiSignalPluginMeta;

export const PHI_SELECT_CONTROL_SIGNALS = {
  emits: [
    { id: "change", action: "change", valueType: "string" },
    { id: "stackMeta", action: "activate", valueType: "none" },
    { id: "activeSlotIndex", action: "change", valueType: "number" },
    ...PHI_CONTROL_FOCUS_SIGNALS.emits,
  ],
  listens: [
    { ...PHI_CONTROL_SET_VALUE_SIGNAL, channel: "selection", valueType: "string" },
    {
      id: "stackMeta",
      channel: "stackMeta",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.stackMeta,
    },
    { ...PHI_CONTROL_CLEAR_SIGNAL, channel: "selection" },
  ],
} satisfies PhiSignalPluginMeta;

/**
 * Replacing a select's options from a signal, sent as `{ options }`.
 *
 * The whole list, not single entries: whoever sends it has decided what the select offers, and a
 * merge would leave entries standing that the sender no longer means. The sent list stands until the
 * Control's configured options change. Declared by the select box alone; the segmented control and
 * the stack tabs share the select signals but take their options from a Stack, not from a sender.
 */
export const PHI_SELECT_CONTROL_OPTIONS_SIGNAL = {
  id: "options",
  channel: "options",
  action: "change",
  valueType: "json",
  valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.controlOptions,
} as const;

export const PHI_MULTI_SELECT_CONTROL_SIGNALS = {
  emits: [
    { id: "change", action: "change", valueType: "enum[]" },
    ...PHI_CONTROL_FOCUS_SIGNALS.emits,
  ],
  listens: [
    { ...PHI_CONTROL_SET_VALUE_SIGNAL, channel: "selection", valueType: "enum[]" },
    { ...PHI_CONTROL_CLEAR_SIGNAL, channel: "selection" },
  ],
} satisfies PhiSignalPluginMeta;
