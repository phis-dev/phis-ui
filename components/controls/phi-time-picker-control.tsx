"use client";

import { TimePicker } from "antd";
import dayjs, { type Dayjs } from "dayjs";

import { isPhiIsoTime } from "../../types/calendar";
import type { PhiControlSize, PhiControlVariant } from "../../types/control";
import { PhiLabeledControl, usePhiControlLabel } from "./phi-labeled-control";

/**
 * A wall-clock time: an hour and a minute, and the second where `seconds` asks for it -- no day, no time
 * zone, no calendar. Opening hours, a daily cut-off: a time that means the same on every day and in
 * every zone it is read in.
 *
 * The value is the time as text, `HH:MM`, or `HH:MM:SS` with `seconds`, and `null` for none; a value that
 * is no such time shows as none. A time picked is written in the precision the Control takes, so a held
 * `08:30:15` picked again without `seconds` becomes `08:30`.
 */
export type PhiTimePickerControlProps = {
  /** The DOM id of the input, so a `<label for>` outside the control can name it. */
  id?: string;
  value?: string | null;
  seconds?: boolean;
  label?: string;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  allowClear?: boolean;
  size?: PhiControlSize;
  variant?: PhiControlVariant;
  /** Where the panel is mounted, given the element that opened it; the document's end where left out. */
  getPopupContainer?: (triggerNode: HTMLElement) => HTMLElement;
  onChange?: (value: string | null) => void;
};

function readTime(value: string | null | undefined): Dayjs | null {
  // On a fixed day, never today's: the day is not part of the value, and the clock is not read in a render.
  return isPhiIsoTime(value) ? dayjs(`2000-01-01T${value}`) : null;
}

function writeTime(value: Dayjs, seconds: boolean) {
  return value.format(seconds ? "HH:mm:ss" : "HH:mm");
}

export function PhiTimePickerControl({
  id,
  value,
  seconds = false,
  label,
  ariaLabel,
  placeholder,
  disabled,
  readOnly,
  allowClear = true,
  size,
  variant,
  getPopupContainer,
  onChange,
}: PhiTimePickerControlProps) {
  const { labelId, labelledBy, fieldAria } = usePhiControlLabel(label, ariaLabel);
  const format = seconds ? "HH:mm:ss" : "HH:mm";
  return (
    <PhiLabeledControl label={label} labelId={labelId} fill>
      <TimePicker
        id={id}
        value={readTime(value)}
        format={format}
        showNow={false}
        // A time typed or picked is the value at once, as in every other field; no OK to press.
        needConfirm={false}
        allowClear={allowClear}
        disabled={disabled}
        inputReadOnly={readOnly}
        placeholder={placeholder}
        size={size}
        variant={variant}
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        {...fieldAria}
        getPopupContainer={getPopupContainer}
        style={{ width: "100%" }}
        onChange={(next) => onChange?.(next ? writeTime(next, seconds) : null)}
      />
    </PhiLabeledControl>
  );
}
