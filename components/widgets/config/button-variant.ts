import type { PhiButtonType } from "../../controls/phi-button-types";
import type { PhiThemeGradientKey } from "../../../theme/phi-theme-gradients";
import { readString } from "./primitive-readers";
import { PHI_BUTTON_VARIANTS, type PhiButtonVariant } from "./button-variant-options";

export { PHI_BUTTON_VARIANTS, PHI_BUTTON_VARIANT_FIELD_OPTIONS, type PhiButtonVariant } from "./button-variant-options";

export function readPhiButtonVariant(value: unknown): PhiButtonVariant | undefined {
  const variant = readString(value);
  return (PHI_BUTTON_VARIANTS as readonly string[]).includes(variant ?? "")
    ? variant as PhiButtonVariant
    : undefined;
}

/*
 * A gradient Button is a primary one underneath -- its colour is the edge and the fallback where the
 * run is not drawn -- and a glass one is the plain one with a pane over it.
 */
const PHI_BUTTON_TYPE_BY_VARIANT: Record<PhiButtonVariant, PhiButtonType> = {
  normal: "default",
  primary: "primary",
  dashed: "dashed",
  subtle: "text",
  link: "link",
  gradient: "primary",
  glass: "default",
};

/** What the Button Control is handed for a variant: its primitive type, and the run or the pane. */
export type PhiButtonVariantPresentation = {
  type?: PhiButtonType;
  gradient?: PhiThemeGradientKey;
  glass?: boolean;
};

/**
 * A variant as the Button Control's props. The `gradient` variant takes the slot it names, the Theme's
 * first where it names none, so choosing the variant alone already draws a run.
 */
export function resolvePhiButtonVariantPresentation(
  variant: PhiButtonVariant | undefined,
  gradient?: PhiThemeGradientKey,
): PhiButtonVariantPresentation {
  if (!variant) return {};
  return {
    type: PHI_BUTTON_TYPE_BY_VARIANT[variant],
    ...(variant === "gradient" ? { gradient: gradient ?? "gradient1" } : {}),
    ...(variant === "glass" ? { glass: true } : {}),
  };
}
