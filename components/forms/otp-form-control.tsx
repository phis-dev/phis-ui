"use client";

import type { PhiFormFieldProviderProps } from "./form-provider-registry";
import { PhiOtpControl } from "../controls/phi-otp-control";

/**
 * The shared `otp` field provider Control: a code of known length, one character per cell (FORMS.md). Its
 * value is the string the cells hold, complete or not. The cells have no single input the label could
 * point at, so the field's label is their accessible name.
 */
export function PhiOtpFormControl({ field, label, value, onChange, disabled, readOnly, size }: PhiFormFieldProviderProps) {
  return (
    <PhiOtpControl
      size={size}
      ariaLabel={label}
      length={typeof field.config?.length === "number" ? field.config.length : undefined}
      characters={field.config?.characters === "alphanumeric" ? "alphanumeric" : "digits"}
      value={typeof value === "string" ? value : ""}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(nextValue) => onChange?.(nextValue)}
    />
  );
}
