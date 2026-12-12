"use client";

import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";

import { PhiAddressControl } from "../controls/phi-address-control";
import { PhiCheckboxGroupControl } from "../controls/phi-checkbox-group-control";
import { PhiCountrySelectControl } from "../controls/phi-country-select-control";
import { PhiPhoneControl } from "../controls/phi-phone-control";
import { PhiFormFieldAriaProvider } from "../controls/phi-labeled-control";
import { usePhiIntlLocale } from "../root/phi-intl-locale";
import { readPhiCountryCode } from "../../constants/countries";
import { readPhiLocaleCountry } from "../../helpers/phone-number";
import { PhiDimensionControl } from "../controls/phi-dimension-control";
import { readPhiDimensionValue } from "../../types/dimension";
import {
  PHI_ADDRESS_PARTS,
  findPhiAddressProblems,
  readPhiAddressFieldValue,
  type PhiAddressPart,
  type PhiAddressProblem,
} from "../../helpers/address-field";
import { readPhiFlagsFieldConfig, readPhiFlagsFieldValue, writePhiFlagsFieldValue } from "./flags-field";
import { readPhiFormPartColumns } from "./form-provider-contract";
import type { PhiFormFieldProviderProps } from "./form-provider-registry";
import { readPhiFormAddressLabels, type PhiFormAddressLabels } from "./structured-field-labels";

/*
 * The fields whose value has a shape of its own -- a country code, an address, a bit-flag number --
 * loaded only where one is rendered.
 */

export const PhiCountryFormControl: ComponentType<PhiFormFieldProviderProps> = ({
  id, field, value, onChange, placeholder, disabled, readOnly, size, getPopupContainer,
}) => (
  <PhiCountrySelectControl
    size={size}
    getPopupContainer={getPopupContainer}
    id={id}
    value={typeof value === "string" ? value : null}
    placeholder={placeholder}
    allowClear={field.config?.allowClear === true}
    disabled={disabled}
    readOnly={readOnly}
    onChange={(code) => onChange?.(code ?? undefined)}
  />
);

/** The key in the Form's Label Set for the name of the calling-code list, English where the Form states none. */
export const PHI_FORM_TEL_COUNTRY_LABEL_KEY = "telCountryCode";

/**
 * A telephone number (`PhiPhoneControl`): calling code and number as one field, the value E.164. The
 * country assumed for a number that names none is the Form's own `country` field where it has one, else
 * the region of the page's locale (de-CH gives CH), else none.
 */
export const PhiTelFormControl: ComponentType<PhiFormFieldProviderProps> = ({
  id, field, value, onChange, labels, placeholder, disabled, readOnly, formContext, size, getPopupContainer,
}) => {
  const locale = usePhiIntlLocale();
  const formCountry = readPhiCountryCode(formContext?.getValues().country);
  return (
    <PhiPhoneControl
      id={id}
      size={size}
      getPopupContainer={getPopupContainer}
      value={typeof value === "string" ? value : null}
      defaultCountry={formCountry ?? readPhiLocaleCountry(locale)}
      countryAriaLabel={labels?.[PHI_FORM_TEL_COUNTRY_LABEL_KEY]?.trim() || undefined}
      placeholder={placeholder}
      autoComplete={field.autoComplete}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(next) => onChange?.(next)}
    />
  );
};

function describeProblem(problem: PhiAddressProblem, labels: PhiFormAddressLabels) {
  if (problem.kind === "tooLong") {
    return labels.tooLong.replace("%1", labels[problem.part]).replace("%2", String(problem.max));
  }
  switch (problem.part) {
    case "name": return labels.nameRequired;
    case "line1": return labels.line1Required;
    case "city": return labels.cityRequired;
    case "email": return labels.emailInvalid;
    default: return labels.countryRequired;
  }
}

/**
 * One address, `PhisSiteAddressInput`, as one value. Each part is held to what Core takes -- the four
 * required parts, the column widths, a country of the list -- and while one is not, the field holds the
 * Form's submit with the first sentence (`formContext.holdSubmit`); a part says what is wrong with it once
 * it has been left.
 */
export const PhiAddressFormControl: ComponentType<PhiFormFieldProviderProps> = ({
  id, field, value, onChange, labels, disabled, readOnly, formContext, size, getPopupContainer,
}) => {
  const address = readPhiAddressFieldValue(value);
  const words = useMemo(() => readPhiFormAddressLabels(labels), [labels]);
  const problems = findPhiAddressProblems(address);
  const [left, setLeft] = useState<ReadonlySet<PhiAddressPart>>(() => new Set());
  const hold = problems[0] ? describeProblem(problems[0], words) : null;
  const holdSubmit = formContext?.holdSubmit;
  /*
   * A refused submit leaves every part, so each wrong part says its own sentence under itself. Written
   * under the whole field as well, the first sentence stood a second time below the country.
   */
  const showEveryPart = useCallback(() => setLeft(new Set(PHI_ADDRESS_PARTS)), [setLeft]);

  useEffect(() => {
    holdSubmit?.(field.key, hold, showEveryPart);
  }, [field.key, hold, holdSubmit, showEveryPart]);
  useEffect(() => () => holdSubmit?.(field.key, null), [field.key, holdSubmit]);

  const errors: Partial<Record<PhiAddressPart, string>> = {};
  for (const problem of problems) {
    if (left.has(problem.part) && !errors[problem.part]) errors[problem.part] = describeProblem(problem, words);
  }

  // Each part is named, required and refused on its own (`PhiFormFieldPart`); none of them is the whole field.
  return (
    <PhiFormFieldAriaProvider value={null}>
    <PhiAddressControl
      id={id}
      size={size}
      partColumns={readPhiFormPartColumns(field)}
      getPopupContainer={getPopupContainer}
      value={address}
      labels={Object.fromEntries(PHI_ADDRESS_PARTS.map((part) => [part, words[part]])) as Record<PhiAddressPart, string>}
      errors={errors}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(next) => onChange?.(next)}
      onPartBlur={(part) => setLeft((current) => (current.has(part) ? current : new Set([...current, part])))}
    />
    </PhiFormFieldAriaProvider>
  );
};

/**
 * A width and a height (`PhiDimensionControl`), `null` when both are empty. The pair is one field with
 * one label; each half is named by its placeholder, as the Control names them everywhere.
 */
export const PhiDimensionFormControl: ComponentType<PhiFormFieldProviderProps> = ({
  value, onChange, label, disabled, readOnly, size, getPopupContainer,
}) => (
  <PhiDimensionControl
    size={size}
    ariaLabel={label}
    value={readPhiDimensionValue(value)}
    disabled={disabled}
    readOnly={readOnly}
    getPopupContainer={getPopupContainer}
    onChange={(next) => onChange?.(next)}
  />
);

/** Several yes-or-no answers as one bit-flag number (`flags-field.ts`). */
export const PhiFlagsFormControl: ComponentType<PhiFormFieldProviderProps> = ({
  field, value, onChange, options, disabled, readOnly, size,
}) => {
  // The checkbox group holds text; a bit stated as a number is the same bit (`flags-field.ts`).
  const offered = useMemo(() => (options ?? []).map((option) => ({ ...option, value: String(option.value) })), [options]);
  const config = useMemo(() => readPhiFlagsFieldConfig(field.config, offered), [field.config, offered]);
  const mask = readPhiFlagsFieldValue(value);
  const checked = offered.filter((option) => (mask & (config.bits.get(option.value) ?? 0)) !== 0).map((option) => option.value);
  return (
    <PhiCheckboxGroupControl
      vertical
      size={size}
      value={checked}
      disabled={disabled}
      readOnly={readOnly}
      options={offered.map((option) => {
        const needed = config.requires.get(config.bits.get(option.value) ?? 0);
        return needed !== undefined && (mask & needed) === 0 ? { ...option, disabled: true } : option;
      })}
      onChange={(next) => onChange?.(writePhiFlagsFieldValue(config, mask, next.map(String)))}
    />
  );
};
