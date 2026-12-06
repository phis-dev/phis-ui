"use client";

import type { PhiFormFieldProviderProps } from "./form-provider-registry";
import { PhiTypographyControl } from "../controls/phi-typography-control";
import { usePhiIntlLocale, usePhiIntlTimeZone } from "../root/phi-intl-locale";
import { formatPhiDate, formatPhiDateTime } from "../../helpers/format-date-time";
import { isPhiIsoDate } from "../../types/calendar";
import { readPhiFormDisplayFieldConfig, type PhiFormDisplayFieldFormat } from "./display-field";

/**
 * The text a `display` field shows for its value, or `null` for none: a text or a finite number as it
 * stands, a list of them joined, a day or a moment formatted where the config says so. A day
 * (`YYYY-MM-DD`) has no zone and is formatted as the day it names; an instant shown as a day is the day it
 * falls on in the Site's zone. Anything else -- an object, a flag -- has no reading as text and shows none.
 */
export function formatPhiFormDisplayFieldValue(
  value: unknown,
  format: PhiFormDisplayFieldFormat,
  intl: { locale: string; timeZone: string },
): string | null {
  if (Array.isArray(value)) {
    const parts = value.flatMap((entry) => {
      const text = formatPhiFormDisplayFieldValue(entry, format, intl);
      return text == null ? [] : [text];
    });
    return parts.length > 0 ? parts.join(", ") : null;
  }
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value !== "string" || !value.trim()) return null;
  if (format === "date") return formatPhiDate(value, intl.locale, isPhiIsoDate(value) ? "UTC" : intl.timeZone);
  if (format === "datetime") return formatPhiDateTime(value, intl.locale, intl.timeZone);
  return value;
}

/**
 * The shared `display` field provider Control: the value as text, nothing to edit and nothing sent
 * (`display-field.ts`). No value reads as a dash, so the row still says there is none. A small Form writes
 * it in the size of its labels (FORMS.md, "Size").
 */
export function PhiDisplayFormControl({ id, field, value, size }: PhiFormFieldProviderProps) {
  const locale = usePhiIntlLocale();
  const timeZone = usePhiIntlTimeZone();
  const { format } = readPhiFormDisplayFieldConfig(field.config);
  const text = formatPhiFormDisplayFieldValue(value, format, { locale, timeZone });
  return (
    <PhiTypographyControl
      id={id}
      type={text == null ? "secondary" : undefined}
      // As tall as the label beside it, which the Form makes as tall as a control, so the two read as one line.
      style={{
        display: "inline-flex",
        alignItems: "center",
        minHeight: "var(--phi-form-label-min-height)",
        margin: 0,
        ...(size === "small" ? { fontSize: "var(--phi-form-cell-label-font-size)" } : {}),
      }}
    >
      {text ?? "—"}
    </PhiTypographyControl>
  );
}
