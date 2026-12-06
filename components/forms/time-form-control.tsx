"use client";

import type { PhiFormFieldProviderProps } from "./form-provider-registry";
import { PhiTimePickerControl } from "../controls/phi-time-picker-control";
import { readPhiFormTimeFieldConfig } from "./temporal-field";

/**
 * The shared `time` field provider Control: a wall-clock time, no date and no zone. Its Form value is
 * `HH:MM`, or `HH:MM:SS` with `config.seconds`, or `null` once cleared -- never `""` (FORMS.md).
 */
export function PhiTimeFormControl({
  id,
  field,
  value,
  onChange,
  placeholder,
  disabled,
  readOnly,
  size,
  getPopupContainer,
}: PhiFormFieldProviderProps) {
  const { seconds } = readPhiFormTimeFieldConfig(field.config);
  return (
    <PhiTimePickerControl
      id={id}
      value={typeof value === "string" ? value : null}
      seconds={seconds}
      placeholder={placeholder}
      disabled={disabled}
      readOnly={readOnly}
      size={size}
      getPopupContainer={getPopupContainer}
      onChange={(next) => onChange?.(next)}
    />
  );
}
