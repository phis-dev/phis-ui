"use client";

import type { ReactNode } from "react";

import type { PhiFormFieldProviderProps } from "./form-provider-registry";
import { PhiButtonControl } from "../controls/phi-button-control";
import { usePhiFormFieldAria } from "../controls/phi-labeled-control";
import { resolvePhiButtonVariantPresentation } from "../widgets/config/button-variant";
import { resolvePhiButtonIcon } from "../widgets/client/shared/phi-button-icons";
import { readPhiFormButtonFieldConfig } from "./button-field";

/**
 * The shared `button` field provider Control (FORMS.md, "Buttons among the fields"): a real
 * `<button type="button">` named by its words, the field's `controlLabel`, in the Form's size, with the
 * icon and variant of its config. A press is `onPress`, which the Form hands it; what the press does --
 * send `command`, or submit with this button's answer -- is the Form's, from the descriptor's `button`.
 *
 * `type="button"`, also for a submitting one: a submit button inside the form element would be pressed
 * by Enter in any of its fields (the browser's implicit submission), which would put its answer in a
 * submit nobody pressed it for and bypass the placement's `submitOnEnter`.
 *
 * Its description stands beside its label, as every field's does (`checkPhiFormDescriptorFields` refuses
 * one on a button without a label), so the button itself draws no tooltip and opens no floating layer.
 * Its name stays its own words; the label and the description reach it as its description
 * (`aria-describedby`), which the Form hands down.
 */
export function PhiButtonFormControl({
  field,
  controlLabel,
  size,
  disabled,
  onPress,
}: PhiFormFieldProviderProps) {
  const { icon, variant } = readPhiFormButtonFieldConfig(field.config);
  const describedBy = usePhiFormFieldAria()?.describedBy;
  return (
    <PhiButtonControl
      htmlType="button"
      label={controlLabel}
      ariaDescribedBy={describedBy}
      size={size}
      disabled={disabled}
      {...resolvePhiButtonVariantPresentation(variant)}
      {...(icon ? { icon: resolvePhiButtonIcon(icon) as Exclude<ReactNode, string> } : {})}
      onClick={onPress}
    />
  );
}
