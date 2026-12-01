import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import {
  buildPhiChoiceControlOptionFields,
  PHI_CHOICE_CONTROL_CONFIG_FIELDS,
  PHI_CHOICE_CONTROL_VALUE_MODE_FIELD,
  parsePhiStackChoiceControlConfig,
  type PhiStackChoiceControlConfig,
} from "../../../../../components/widgets/config/choice-shared";
import { readBoolean, readString } from "../../../../../components/widgets/config/parser-primitives";
import { PHI_SELECT_CONTROL_SIGNALS } from "../../../../../components/widgets/signals/control-signal-capabilities";

/**
 * Steps are a choice drawn as a sequence.
 *
 * Each step is an option -- its value the step's key, its label the title, its description the line
 * under it -- and the step in progress is the chosen value. That makes the Stack coupling the one the
 * Segmented already has: with Value Mode "Stack Slot Index" the steps are the followed Stack's slots and
 * follow its active slot, and a step pressed activates its slot. A wizard is a Stack with Steps above it.
 */
export type PhiStepsWidgetConfig = Omit<PhiStackChoiceControlConfig, "presentation"> & {
  orientation?: "horizontal" | "vertical";
  /** Where a step's title stands in a horizontal row: beside its marker, or below it (`PhiStepsControl`). */
  titlePlacement?: "beside" | "below";
  stepMarker?: "number" | "dot";
  /** Whether a step can be pressed to go to it. Off, the steps only show where the sequence stands. */
  navigable?: boolean;
  /**
   * Which steps a navigable row lets go to: `all`, or only the steps `past` the one in progress -- a wizard
   * whose later steps need what the earlier ones ask, where a step not reached yet cannot be pressed.
   */
  navigableSteps?: PhiStepsNavigableSteps;
};

export const PHI_STEPS_NAVIGABLE_STEPS = ["all", "past"] as const;
export type PhiStepsNavigableSteps = (typeof PHI_STEPS_NAVIGABLE_STEPS)[number];

function parsePhiStepsWidgetConfig(config: Record<string, unknown>): PhiStepsWidgetConfig {
  const { presentation: _choicePresentation, ...choice } = parsePhiStackChoiceControlConfig(config);
  return {
    ...choice,
    orientation: readString(config.orientation) === "vertical" ? "vertical" : "horizontal",
    titlePlacement: readString(config.titlePlacement) === "below" ? "below" : "beside",
    stepMarker: readString(config.stepMarker) === "dot" ? "dot" : "number",
    navigable: readBoolean(config.navigable) ?? false,
    navigableSteps: readString(config.navigableSteps) === "past" ? "past" : "all",
  };
}

export const PHI_STEPS_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("steps"),
  typeKey: "steps",
  title: "Steps",
  description: "Where a sequence stands, as numbered steps; can follow and drive a Stack.",
  category: "content",
  icon: "antd:ordered-list-outlined",
  iconFamily: "basic",
  slotSizePolicy: { configField: "orientation", byValue: { vertical: "intrinsic" }, otherwise: "fill-inline" },
  runtimeSignals: {
    ...PHI_SELECT_CONTROL_SIGNALS,
  },
  fields: [
    { key: "value", type: "string", label: "Current Step" },
    PHI_CHOICE_CONTROL_VALUE_MODE_FIELD,
    ...buildPhiChoiceControlOptionFields("toolbar"),
    {
      key: "orientation",
      type: "choice",
      label: "Orientation",
      heading: "Steps",
      options: [
        { value: "horizontal", label: "Horizontal" },
        { value: "vertical", label: "Vertical" },
      ],
    },
    {
      key: "titlePlacement",
      type: "choice",
      label: "Titles",
      options: [
        { value: "beside", label: "Beside" },
        { value: "below", label: "Below" },
      ],
      visibleWhen: { field: "orientation", notEquals: "vertical" },
    },
    {
      key: "stepMarker",
      type: "choice",
      label: "Marker",
      options: [
        { value: "number", label: "Numbers" },
        { value: "dot", label: "Dots" },
      ],
    },
    { key: "navigable", type: "boolean", label: "Navigable" },
    {
      key: "navigableSteps",
      type: "choice",
      label: "Navigable steps",
      options: [
        { value: "all", label: "All" },
        { value: "past", label: "Past only" },
      ],
      visibleWhen: { field: "navigable", equals: true },
    },
    ...PHI_CHOICE_CONTROL_CONFIG_FIELDS,
  ],
  defaultConfig: {
    key: "steps",
    valueMode: "raw",
    optionsProvider: null,
    orientation: "horizontal",
    titlePlacement: "beside",
    stepMarker: "number",
    navigable: false,
    navigableSteps: "all",
    value: "step1",
    options: [
      { value: "step1", label: "Step 1" },
      { value: "step2", label: "Step 2" },
      { value: "step3", label: "Step 3" },
    ],
  },
  parseConfig: parsePhiStepsWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiStepsWidgetConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "title"
  | "description"
  | "category"
  | "icon"
  | "iconFamily"
  | "slotSizePolicy"
  | "runtimeSignals"
  | "fields"
  | "defaultConfig"
  | "parseConfig"
>;
