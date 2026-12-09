"use client";

import { Select } from "antd";
import { useMemo, useState, type CSSProperties } from "react";

import { readPhiCountryCode, type PhiCountryCode } from "../../constants/countries";
import { listPhiCountryOptions } from "../../helpers/country-names";
import {
  parsePhiPhoneNumber,
  phiCountryFlag,
  PHI_PHONE_COUNTRIES,
  readPhiCallingCode,
  readPhiPhoneInput,
  serializePhiPhoneNumber,
} from "../../helpers/phone-number";
import type { PhiControlSize } from "../../types/control";
import { usePhiIntlLocale } from "../root/phi-intl-locale";
import { PhiCompactGroupControl } from "./phi-compact-group-control";
import { PhiTextControl } from "./phi-text-control";

export type PhiPhoneControlProps = {
  /** The DOM id of the number input, so a `<label for>` outside the control names it. */
  id?: string;
  /** E.164 without spaces ("+41791234567"); a number without "+" shows its digits as the national part. */
  value?: string | null;
  /** The country assumed while the value names none. */
  defaultCountry?: string | null;
  /** The accessible name of the number input where no `<label for>` stands beside it. */
  ariaLabel?: string;
  /** The accessible name of the country list. */
  countryAriaLabel?: string;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
  readOnly?: boolean;
  size?: PhiControlSize;
  style?: CSSProperties;
  getPopupContainer?: (triggerNode: HTMLElement) => HTMLElement;
  /** The number as E.164, or `undefined` once it is empty -- never an empty string. */
  onChange?: (value: string | undefined) => void;
};

/**
 * A telephone number as one field: a country's calling code chosen from a searchable list, joined to the
 * input for the rest of the number. The value is the whole number in E.164 (`helpers/phone-number.ts`),
 * so the country is part of what is stored; it is not a second value.
 */
export function PhiPhoneControl({
  id,
  value,
  defaultCountry,
  ariaLabel,
  countryAriaLabel = "Country calling code",
  placeholder,
  autoComplete,
  disabled = false,
  readOnly = false,
  size,
  style,
  getPopupContainer,
  onChange,
}: PhiPhoneControlProps) {
  const locale = usePhiIntlLocale();
  const options = useMemo(() => {
    const withCode = new Set<string>(PHI_PHONE_COUNTRIES);
    return listPhiCountryOptions(locale)
      .filter((option) => withCode.has(option.value))
      .map((option) => {
        const code = `+${readPhiCallingCode(option.value)}`;
        const flag = phiCountryFlag(option.value);
        return { value: option.value, label: `${flag} ${option.label} ${code}`, short: `${flag} ${code}` };
      });
  }, [locale]);
  /* The country picked while the value says none, or says a code several countries share. */
  const [chosen, setChosen] = useState<PhiCountryCode | null>(null);
  /* An international number being typed ("+4…") shown as typed until the field is left; the value is parsed from it at once. */
  const [draft, setDraft] = useState<string | null>(null);
  const preferred = chosen ?? readPhiCountryCode(defaultCountry);
  const parts = parsePhiPhoneNumber(value, preferred);
  const country = parts.country;

  return (
    <PhiCompactGroupControl block size={size} style={{ width: "100%", minWidth: 0, ...style }}>
      <Select<PhiCountryCode>
        aria-label={countryAriaLabel}
        disabled={disabled}
        open={readOnly ? false : undefined}
        options={options}
        optionLabelProp="short"
        optionFilterProp="label"
        showSearch
        popupMatchSelectWidth={false}
        getPopupContainer={getPopupContainer}
        placeholder="+…"
        variant="filled"
        value={country ?? undefined}
        style={{ flex: "0 0 104px", width: 104 }}
        onChange={(next) => {
          if (readOnly) return;
          setChosen(next);
          setDraft(null);
          onChange?.(serializePhiPhoneNumber(next, parts.national));
        }}
      />
      <PhiTextControl
        id={id}
        inputType="phone"
        ariaLabel={ariaLabel}
        autoComplete={autoComplete}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        value={draft ?? parts.national}
        style={{ flex: "1 1 0", minWidth: 0 }}
        onBlur={() => setDraft(null)}
        onChange={(text) => {
          const typed = text ?? "";
          setDraft(typed.trim().startsWith("+") ? typed : null);
          const next = readPhiPhoneInput(typed, country);
          if (next.country !== country) setChosen(next.country);
          onChange?.(next.value);
        }}
      />
    </PhiCompactGroupControl>
  );
}
