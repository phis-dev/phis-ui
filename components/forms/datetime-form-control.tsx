"use client";

import type { PhiFormFieldProviderProps } from "./form-provider-registry";
import { usePhiIntlTimeZone } from "../root/phi-intl-locale";
import { PhiDatePickerControl } from "../controls/phi-date-picker-control";
import { usePhiCalendarAdapterClient } from "../runtime/runtime-module-calendar-adapter-client-manifest";
import {
  isPhiIsoDate,
  isPhiTemporalSelection,
  type PhiCalendarSystemId,
  type PhiTemporalSelection,
} from "../../types/calendar";
import { readPhiFormCalendarFieldConfig, readPhiFormDateTimeFieldConfig } from "./temporal-field";
import { readZoneWallTime } from "../../helpers/zone-wall-time";

const EMPTY_DATE_TIME_SELECTION: PhiTemporalSelection = { mode: "single", value: null };

/*
 * The field's calendar (`config.calendarAdapterKey`, `temporal-field.ts`): the adapter that draws the picker, and
 * the calendar system the selection handed to it is in. The value itself stays ISO in every calendar;
 * the adapter shows it and takes it in its own, and answers with the ISO day or instant it means.
 */
function useFieldCalendar(field: PhiFormFieldProviderProps["field"]) {
  const { calendarAdapterKey } = readPhiFormCalendarFieldConfig(field.config);
  return { adapterKey: calendarAdapterKey, calendarSystem: usePhiCalendarAdapterClient(calendarAdapterKey).calendarSystem };
}

/**
 * The wall time an instant reads as in `timeZone`, `YYYY-MM-DDTHH:mm:ss`: what the picker shows and what
 * it converts a pick back through, in the same zone. It once showed the instant's UTC wall time and
 * converted a pick through the field's zone, so a held 10:00Z in Zurich read 10:00 and, picked again
 * unchanged, was sent as 09:00Z.
 */
function readZoneLocalDateTime(instant: string, timeZone: string) {
  const { isoDate, isoTime } = readZoneWallTime(instant, timeZone);
  return `${isoDate}T${isoTime}`;
}

function buildSelection(value: unknown, timeZone: string, calendar: PhiCalendarSystemId): PhiTemporalSelection {
  if (typeof value !== "string" || !value.trim() || Number.isNaN(Date.parse(value))) {
    return EMPTY_DATE_TIME_SELECTION;
  }
  const instant = new Date(value).toISOString();
  return {
    mode: "single",
    value: {
      kind: "datetime",
      value: {
        calendar,
        localDateTime: readZoneLocalDateTime(instant, timeZone),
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
  const siteTimeZone = usePhiIntlTimeZone();
  const timeZone = readPhiFormDateTimeFieldConfig(field.config).timeZone ?? siteTimeZone;
  const { adapterKey, calendarSystem } = useFieldCalendar(field);

  return (
    <PhiDatePickerControl
      adapterKey={adapterKey}
      selection={buildSelection(value, timeZone, calendarSystem)}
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

function buildDaySelection(value: unknown, calendar: PhiCalendarSystemId): PhiTemporalSelection {
  return isPhiIsoDate(value)
    ? { mode: "single", value: { kind: "date", value: { calendar, isoDate: value } } }
    : EMPTY_DATE_TIME_SELECTION;
}

/**
 * The shared `date` field provider Control: one calendar day. Its Form value is `YYYY-MM-DD` as picked,
 * with no time and no zone to convert through, or `null` once cleared -- never `""` (FORMS.md). The day
 * is shown and picked in the field's calendar (`config.calendarAdapterKey`); the value is the ISO day all the same.
 */
export function PhiDateFormControl({
  field,
  value,
  onChange,
  placeholder,
  disabled,
  readOnly,
  size,
  getPopupContainer,
}: PhiFormFieldProviderProps) {
  const { adapterKey, calendarSystem } = useFieldCalendar(field);
  return (
    <PhiDatePickerControl
      adapterKey={adapterKey}
      selection={buildDaySelection(value, calendarSystem)}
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
