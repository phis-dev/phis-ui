"use client";

import type { PhiFormFieldProviderProps } from "./form-provider-registry";
import { PhiDatePickerControl } from "../controls/phi-date-picker-control";
import { isPhiIsoDate, isPhiTemporalSelection, type PhiTemporalSelection } from "../../types/calendar";
import { PHI_GREGORY_CALENDAR_ADAPTER_KEY } from "../../types/calendar-keys";

const EMPTY_DATE_TIME_SELECTION: PhiTemporalSelection = { mode: "single", value: null };

function buildSelection(value: unknown, timeZone: string): PhiTemporalSelection {
  if (typeof value !== "string" || !value.trim() || Number.isNaN(Date.parse(value))) {
    return EMPTY_DATE_TIME_SELECTION;
  }
  const instant = new Date(value).toISOString();
  return {
    mode: "single",
    value: {
      kind: "datetime",
      value: {
        calendar: "gregory",
        localDateTime: instant.slice(0, 19),
        timeZone,
        instant,
      },
    },
  };
}

function readInstant(selection: PhiTemporalSelection): string | null {
  if (selection.mode !== "single" || selection.value?.kind !== "datetime") {
    return null;
  }
  return selection.value.value.instant;
}

/**
 * The shared datetime field provider Control. Its Form value is a normalized ISO-8601 instant
 * string (or null), so descriptor Forms submit plain JSON to flat section endpoints without any
 * client-side payload transformation.
 */
export function PhiDateTimeFormControl({
  field,
  value,
  onChange,
  placeholder,
  disabled,
  readOnly,
  size,
  getPopupContainer,
}: PhiFormFieldProviderProps) {
  const timeZone = typeof field.config?.timeZone === "string" && field.config.timeZone.trim()
    ? field.config.timeZone.trim()
    : "UTC";

  return (
    <PhiDatePickerControl
      adapterKey={PHI_GREGORY_CALENDAR_ADAPTER_KEY}
      selection={buildSelection(value, timeZone)}
      selectionMode="single"
      precision="datetime"
      showTime
      timeZone={timeZone}
      allowClear
      controlSize={size}
      getPopupContainer={getPopupContainer}
      placeholder={placeholder}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(selection) => {
        if (!isPhiTemporalSelection(selection)) {
          onChange?.(null);
          return;
        }
        onChange?.(readInstant(selection));
      }}
    />
  );
}

function buildDaySelection(value: unknown): PhiTemporalSelection {
  return isPhiIsoDate(value)
    ? { mode: "single", value: { kind: "date", value: { calendar: "gregory", isoDate: value } } }
    : EMPTY_DATE_TIME_SELECTION;
}

/**
 * The shared `date` field provider Control: one calendar day. Its Form value is `YYYY-MM-DD` as picked,
 * with no time and no zone to convert through, or `null` once cleared -- never `""` (FORMS.md).
 */
export function PhiDateFormControl({
  value,
  onChange,
  placeholder,
  disabled,
  readOnly,
  size,
  getPopupContainer,
}: PhiFormFieldProviderProps) {
  return (
    <PhiDatePickerControl
      adapterKey={PHI_GREGORY_CALENDAR_ADAPTER_KEY}
      selection={buildDaySelection(value)}
      selectionMode="single"
      precision="date"
      // A day is not converted through a zone; the picker reads one only for an instant.
      timeZone="UTC"
      allowClear
      controlSize={size}
      getPopupContainer={getPopupContainer}
      placeholder={placeholder}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(selection) => {
        const day = isPhiTemporalSelection(selection) && selection.mode === "single" && selection.value?.kind === "date"
          ? selection.value.value.isoDate
          : null;
        onChange?.(day);
      }}
    />
  );
}
