import type { PhiCmsConfigField } from "../../../types/cms-plugins";

/** The settings a slider has wherever one is configured: the Slider Widget's and the Form field's. */
export const PHI_SLIDER_SETTING_FIELDS: PhiCmsConfigField[] = [
  { key: "min", type: "number", label: "Minimum" },
  { key: "max", type: "number", label: "Maximum" },
  { key: "step", type: "number", label: "Step", min: 0 },
  { key: "dots", type: "boolean", label: "Step dots" },
  { key: "included", type: "boolean", label: "Highlight selected range" },
  { key: "reverse", type: "boolean", label: "Reverse" },
  {
    key: "tooltipMode",
    type: "choice",
    label: "Tooltip",
    options: [
      { value: "auto", label: "Automatic" },
      { value: "always", label: "Always" },
      { value: "hidden", label: "Hidden" },
    ],
  },
];

/** The same for a cascader's value: the Cascader Widget's and the Form field's. */
export const PHI_CASCADER_VALUE_SETTING_FIELDS: PhiCmsConfigField[] = [
  { key: "allowRoot", type: "boolean", label: "Allow Root" },
  { key: "separator", type: "string", label: "Separator character" },
  { key: "rootValue", type: "string", label: "Root Value" },
  {
    key: "normalize",
    type: "choice",
    label: "Normalize",
    options: [
      { value: "raw", label: "Raw" },
      { value: "path", label: "Path" },
    ],
  },
];
