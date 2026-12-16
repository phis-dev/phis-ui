// No runtime imports: the Form provider contract takes the variants from here without the Widget config parser.

/**
 * How a button in a Widget's config stands out, in words that belong to this package.
 *
 * `normal` is the plain button, `primary` the one a surface leads with, `dashed` an outlined one for an
 * optional step, `subtle` a button without a frame, `link` one that reads as a link. `gradient` is filled
 * with one of the Theme's gradient slots, `glass` a frosted pane for a button over a picture or a run.
 * The Button Control maps them onto its primitive; a config never names the primitive's own vocabulary.
 */
export const PHI_BUTTON_VARIANTS = ["normal", "primary", "dashed", "subtle", "link", "gradient", "glass"] as const;

export type PhiButtonVariant = (typeof PHI_BUTTON_VARIANTS)[number];

export const PHI_BUTTON_VARIANT_FIELD_OPTIONS = [
  { value: "normal", label: "Normal" },
  { value: "primary", label: "Primary" },
  { value: "dashed", label: "Dashed" },
  { value: "subtle", label: "Subtle" },
  { value: "link", label: "Link" },
  { value: "gradient", label: "Gradient" },
  { value: "glass", label: "Glass" },
] as const;
