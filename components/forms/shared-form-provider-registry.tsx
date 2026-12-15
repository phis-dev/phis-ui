"use client";

import {
  createPhiFormProviderRegistry,
  type PhiFormFieldTypeProvider,
  type PhiFormValidationProvider,
} from "./form-provider-registry";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
  PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS,
  PHI_SHARED_FORM_VALIDATION_PROVIDER_DESCRIPTORS,
} from "./form-provider-contract";
import type {
  PhiFormFieldTypeProviderDescriptor,
  PhiFormProviderKey,
  PhiFormValidationProviderDescriptor,
} from "../../types/form-descriptor";
import { isPhiPhoneNumber } from "../../helpers/phone-number";
import { PhiTextControl } from "../controls/phi-text-control";
import { PhiCheckboxControl } from "../controls/phi-checkbox-control";
import { PhiCheckboxGroupControl } from "../controls/phi-checkbox-group-control";
import { PhiSwitchControl } from "../controls/phi-switch-control";
import { lazyPhiFormFieldControl } from "./lazy-form-field-control";

const PhiLazyLinkTargetFormControl = lazyPhiFormFieldControl(() =>
  import("./link-target-form-control").then((module) => module.PhiLinkTargetFormControl));
const PhiLazySelectFormControl = lazyPhiFormFieldControl(() =>
  import("./choice-form-field-controls").then((module) => module.PhiSelectFormControl));
const PhiLazyMultiSelectFormControl = lazyPhiFormFieldControl(() =>
  import("./choice-form-field-controls").then((module) => module.PhiMultiSelectFormControl));
const PhiLazySegmentedFormControl = lazyPhiFormFieldControl(() =>
  import("./choice-form-field-controls").then((module) => module.PhiSegmentedFormControl));
const PhiLazyNumberFormControl = lazyPhiFormFieldControl(() =>
  import("./extended-form-field-controls").then((module) => module.PhiNumberFormControl));
const PhiLazyStorageSizeFormControl = lazyPhiFormFieldControl(() =>
  import("./extended-form-field-controls").then((module) => module.PhiStorageSizeFormControl));
const PhiLazyMoneyFormControl = lazyPhiFormFieldControl(() =>
  import("./extended-form-field-controls").then((module) => module.PhiMoneyFormControl));
const PhiLazyTelFormControl = lazyPhiFormFieldControl(() =>
  import("./structured-form-field-controls").then((module) => module.PhiTelFormControl));
// Loaded where a Form asks for a code, so the cells stay out of every other Form's chunk.
const PhiLazyOtpFormControl = lazyPhiFormFieldControl(() =>
  import("./otp-form-control").then((module) => module.PhiOtpFormControl));
const PhiLazyCountryFormControl = lazyPhiFormFieldControl(() =>
  import("./structured-form-field-controls").then((module) => module.PhiCountryFormControl));
// Eight parts in six rows.
const PhiLazyAddressFormControl = lazyPhiFormFieldControl(() =>
  import("./structured-form-field-controls").then((module) => module.PhiAddressFormControl), 6);
const PhiLazyDimensionFormControl = lazyPhiFormFieldControl(() =>
  import("./structured-form-field-controls").then((module) => module.PhiDimensionFormControl));
const PhiLazyColorFormControl = lazyPhiFormFieldControl(() =>
  import("./color-form-control").then((module) => module.PhiColorFormControl));
const PhiLazySecretInstanceFormControl = lazyPhiFormFieldControl(() =>
  import("./secret-instance-form-control").then((module) => module.PhiSecretInstanceFormControl));
const PhiLazyFlagsFormControl = lazyPhiFormFieldControl(() =>
  import("./structured-form-field-controls").then((module) => module.PhiFlagsFormControl), 2);
const PhiLazySliderFormControl = lazyPhiFormFieldControl(() =>
  import("./extended-form-field-controls").then((module) => module.PhiSliderFormControl));
const PhiLazyCascaderFormControl = lazyPhiFormFieldControl(() =>
  import("./extended-form-field-controls").then((module) => module.PhiCascaderFormControl));
const PhiLazyDateTimeFormControl = lazyPhiFormFieldControl(() =>
  import("./datetime-form-control").then((module) => module.PhiDateTimeFormControl));
const PhiLazyDateFormControl = lazyPhiFormFieldControl(() =>
  import("./datetime-form-control").then((module) => module.PhiDateFormControl));
const PhiLazyTimeFormControl = lazyPhiFormFieldControl(() =>
  import("./time-form-control").then((module) => module.PhiTimeFormControl));
const PhiLazyDisplayFormControl = lazyPhiFormFieldControl(() =>
  import("./display-form-control").then((module) => module.PhiDisplayFormControl));
const PhiLazyButtonFormControl = lazyPhiFormFieldControl(() =>
  import("./button-form-control").then((module) => module.PhiButtonFormControl));
// Collection header, then the Table's or Tree's head and at least one row.
const PhiLazyCompoundTableFormControl = lazyPhiFormFieldControl(() =>
  import("./compound-form-controls").then((module) => module.PhiCompoundTableFormControl), 3);
const PhiLazyCompoundTreeFormControl = lazyPhiFormFieldControl(() =>
  import("./compound-form-controls").then((module) => module.PhiCompoundTreeFormControl), 3);
// The card heading, the Table's head and at least one row.
const PhiLazyListFormControl = lazyPhiFormFieldControl(() =>
  import("./list-form-control").then((module) => module.PhiListFormControl), 3);
// The trigger, and above it the row the attachments occupy once there is one.
const PhiLazyUploadFormControl = lazyPhiFormFieldControl(() =>
  import("./upload-form-control").then((module) => module.PhiUploadFormControl), 2);

/**
 * What a field type is, named by its key, joined to how it renders.
 *
 * The two halves live apart on purpose: the descriptor says what a field type is and travels to the
 * server and the authoring catalogs, while the Control is browser code this file is the only holder
 * of. Joining them used to be a matter of counting -- `...DESCRIPTORS[10]` beside the number Control --
 * and a position is not a name. Inserting a field type in the middle of that list re-paired every
 * entry after it: a Control would be registered under its neighbour's key, one field type would be
 * missing and another duplicated, and nothing in the repository noticed. Typecheck could not: all
 * descriptors have the same shape and `key` is not a literal type. The contract validators walk
 * catalogs rather than this file, and the unit suite is Node-only by design, so it never imports it.
 *
 * Naming the key makes the pairing readable, and makes a wrong one a thrown error at module load
 * rather than a form that quietly renders the wrong control.
 * `scripts/validate-form-provider-registry.mjs` keeps the positional spelling from coming back.
 */
function phiSharedFieldType(
  key: PhiFormProviderKey,
  provider: Omit<PhiFormFieldTypeProvider, keyof PhiFormFieldTypeProviderDescriptor>,
): PhiFormFieldTypeProvider {
  const descriptor = PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS.find((entry) => entry.key === key);
  if (!descriptor) throw new Error(`No shared form field type descriptor for "${key}".`);
  return { ...descriptor, ...provider };
}

/** The same pairing for a validation rule, whose descriptor list had drifted from its keys too. */
function phiSharedValidationRule(
  key: PhiFormProviderKey,
  provider: Omit<PhiFormValidationProvider, keyof PhiFormValidationProviderDescriptor>,
): PhiFormValidationProvider {
  const descriptor = PHI_SHARED_FORM_VALIDATION_PROVIDER_DESCRIPTORS.find((entry) => entry.key === key);
  if (!descriptor) throw new Error(`No shared form validation provider descriptor for "${key}".`);
  return { ...descriptor, ...provider };
}

export const PHI_SHARED_FORM_PROVIDER_REGISTRY = createPhiFormProviderRegistry({
  fieldTypes: [
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.text, {
      Control: ({ id, field, value, onChange, placeholder, disabled, readOnly, size }) => (
        <PhiTextControl
          size={size}
          id={id}
          value={typeof value === "string" ? value : ""}
          inputType={field.config?.inputType === "search" ? "search" : "text"}
          allowClear={field.config?.allowClear === true}
          placeholder={placeholder}
          disabled={disabled}
          readOnly={readOnly}
          autoComplete={field.autoComplete}
          minLength={typeof field.config?.minLength === "number" ? field.config.minLength : undefined}
          maxLength={typeof field.config?.maxLength === "number" ? field.config.maxLength : undefined}
          onChange={(nextValue) => onChange?.(nextValue)}
        />
      ),
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.email, {
      Control: ({ id, field, value, onChange, placeholder, disabled, readOnly, size }) => (
        <PhiTextControl
          size={size}
          id={id}
          value={typeof value === "string" ? value : ""}
          inputType="email"
          placeholder={placeholder}
          disabled={disabled}
          readOnly={readOnly}
          autoComplete={field.autoComplete}
          minLength={typeof field.config?.minLength === "number" ? field.config.minLength : undefined}
          maxLength={typeof field.config?.maxLength === "number" ? field.config.maxLength : undefined}
          onChange={(nextValue) => onChange?.(nextValue)}
        />
      ),
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.password, {
      Control: ({ id, field, value, onChange, placeholder, disabled, readOnly, size }) => (
        <PhiTextControl
          size={size}
          id={id}
          presentation="password"
          value={typeof value === "string" ? value : ""}
          disabled={disabled}
          readOnly={readOnly}
          placeholder={placeholder}
          autoComplete={field.autoComplete}
          minLength={typeof field.config?.minLength === "number" ? field.config.minLength : undefined}
          maxLength={typeof field.config?.maxLength === "number" ? field.config.maxLength : undefined}
          onChange={(nextValue) => onChange?.(nextValue)}
        />
      ),
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.textarea, {
      Control: ({ id, field, value, onChange, placeholder, disabled, readOnly, size }) => (
        <PhiTextControl
          size={size}
          id={id}
          presentation="textarea"
          value={typeof value === "string" ? value : ""}
          disabled={disabled}
          readOnly={readOnly}
          placeholder={placeholder}
          autoComplete={field.autoComplete}
          spellCheck={field.config?.spellCheck === false ? false : undefined}
          minLength={typeof field.config?.minLength === "number" ? field.config.minLength : undefined}
          maxLength={typeof field.config?.maxLength === "number" ? field.config.maxLength : undefined}
          rows={typeof field.config?.rows === "number" ? field.config.rows : undefined}
          onChange={(nextValue) => onChange?.(nextValue)}
        />
      ),
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.hidden, {
      Control: ({ id, value, onChange, size }) => (
        <PhiTextControl
          size={size}
          id={id}
          presentation="hidden"
          value={typeof value === "string" ? value : ""}
          onChange={(nextValue) => onChange?.(nextValue)}
        />
      ),
      valuePropName: "value",
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.checkbox, {
      Control: ({ checked, controlLabel, onChange, disabled, size }) => (
        <PhiCheckboxControl
          size={size}
          checked={checked}
          label={controlLabel}
          disabled={disabled}
          onChange={(nextChecked) => onChange?.(nextChecked)}
        />
      ),
      valuePropName: "checked",
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.select, {
      Control: PhiLazySelectFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.honeypot, {
      Control: ({ id, value, onChange, disabled, size }) => (
        <PhiTextControl
          size={size}
          id={id}
          presentation="hidden"
          tabIndex={-1}
          autoComplete="off"
          value={typeof value === "string" ? value : ""}
          disabled={disabled}
          onChange={(nextValue) => onChange?.(nextValue)}
        />
      ),
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.url, {
      Control: ({ id, field, value, onChange, placeholder, disabled, readOnly, size }) => (
        <PhiTextControl
          size={size}
          id={id}
          value={typeof value === "string" ? value : ""}
          inputType="url"
          placeholder={placeholder}
          disabled={disabled}
          readOnly={readOnly}
          autoComplete={field.autoComplete}
          onChange={(nextValue) => onChange?.(nextValue)}
        />
      ),
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.tel, {
      Control: PhiLazyTelFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.otp, {
      Control: PhiLazyOtpFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.number, {
      Control: PhiLazyNumberFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.slider, {
      Control: PhiLazySliderFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.multiSelect, {
      Control: PhiLazyMultiSelectFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.checkboxGroup, {
      Control: ({ value, onChange, options, disabled, readOnly, size }) => (
        <PhiCheckboxGroupControl
          size={size}
          value={Array.isArray(value) ? value.map(String) : []}
          disabled={disabled}
          readOnly={readOnly}
          options={options ?? []}
          onChange={(nextValue) => onChange?.(nextValue)}
        />
      ),
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.switch, {
      Control: ({ id, checked, controlLabel, onChange, disabled, readOnly, size }) => (
        <PhiSwitchControl
          size={size}
          id={id}
          checked={checked}
          label={controlLabel}
          disabled={disabled}
          readOnly={readOnly}
          onChange={(nextChecked) => onChange?.(nextChecked)}
        />
      ),
      valuePropName: "checked",
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.segmented, {
      Control: PhiLazySegmentedFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.cascader, {
      Control: PhiLazyCascaderFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.table, {
      Control: PhiLazyCompoundTableFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.tree, {
      Control: PhiLazyCompoundTreeFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.datetime, {
      Control: PhiLazyDateTimeFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.upload, {
      Control: PhiLazyUploadFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.storageSize, {
      Control: PhiLazyStorageSizeFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.linkTarget, {
      Control: PhiLazyLinkTargetFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.dimension, {
      Control: PhiLazyDimensionFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.color, {
      Control: PhiLazyColorFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.secretInstance, {
      Control: PhiLazySecretInstanceFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.money, {
      Control: PhiLazyMoneyFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.country, {
      Control: PhiLazyCountryFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.address, {
      Control: PhiLazyAddressFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.flags, {
      Control: PhiLazyFlagsFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.list, {
      Control: PhiLazyListFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.date, {
      Control: PhiLazyDateFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.time, {
      Control: PhiLazyTimeFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.display, {
      Control: PhiLazyDisplayFormControl,
    }),
    phiSharedFieldType(PHI_FORM_FIELD_PROVIDER_KEYS.button, {
      Control: PhiLazyButtonFormControl,
    }),
  ],
  validationRules: [
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.required, {
      createRule: ({ message }) => ({ required: true, message }),
    }),
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.email, {
      createRule: ({ message }) => ({ type: "email", message }),
    }),
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.minLength, {
      createRule: ({ rule, message }) => {
        const min = typeof rule.config?.min === "number" ? rule.config.min : 0;
        return { type: "string", min, message };
      },
    }),
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.minLetters, {
      createRule: ({ rule, message }) => {
        const min = typeof rule.config?.min === "number" ? Math.max(1, Math.trunc(rule.config.min)) : 1;
        return {
          async validator(_, value) {
            const letterCount = String(value ?? "").match(/\p{L}/gu)?.length ?? 0;
            if (!value || letterCount >= min) {
              return;
            }
            throw new Error(message ?? `Value must contain at least ${min} letters.`);
          },
        };
      },
    }),
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.maxLength, {
      createRule: ({ rule, message }) => {
        const max = typeof rule.config?.max === "number" ? rule.config.max : Number.MAX_SAFE_INTEGER;
        return { type: "string", max, message };
      },
    }),
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.exactLength, {
      createRule: ({ rule, message }) => {
        const length = typeof rule.config?.length === "number" ? rule.config.length : 0;
        return { type: "string", len: length, message };
      },
    }),
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.matchesField, {
      createRule: ({ rule, message }) => {
        const field = typeof rule.config?.field === "string" ? rule.config.field : "";
        if (!message) {
          throw new Error("Matches-field validation requires a translated message.");
        }
        return ({ getFieldValue }) => ({
          async validator(_, value) {
            if (!field || value === getFieldValue(field)) {
              return;
            }
            throw new Error(message);
          },
        });
      },
    }),
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.url, {
      createRule: ({ message }) => ({ type: "url", message }),
    }),
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.tel, {
      createRule: ({ message }) => {
        if (!message) {
          throw new Error(
            "Telephone validation requires a translated message because the active Ant Design locales do not provide one.",
          );
        }
        return {
          async validator(_, value) {
            if (value === undefined || value === null || value === "") return;
            if (!isPhiPhoneNumber(value)) throw new Error(message);
          },
        };
      },
    }),
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.pattern, {
      createRule: ({ rule, message }) => {
        const source =
          typeof rule.config?.source === "string" ? rule.config.source : "";
        const flags =
          typeof rule.config?.flags === "string" ? rule.config.flags : "";
        if (!source || source.length > 512) {
          throw new Error("Pattern source must contain between 1 and 512 characters.");
        }
        if (!/^[imsu]*$/.test(flags) || new Set(flags).size !== flags.length) {
          throw new Error("Pattern flags may contain each of i, m, s, and u at most once.");
        }
        return { pattern: new RegExp(source, flags), message };
      },
    }),
    phiSharedValidationRule(PHI_FORM_VALIDATION_PROVIDER_KEYS.number, {
      createRule: ({ rule, message }) => ({
        async validator(_, value) {
          if (value === undefined || value === null || value === "") return;
          const numericValue = Number(value);
          const min = typeof rule.config?.min === "number" ? rule.config.min : undefined;
          const max = typeof rule.config?.max === "number" ? rule.config.max : undefined;
          const step = typeof rule.config?.step === "number" && rule.config.step > 0 ? rule.config.step : undefined;
          const precision = typeof rule.config?.precision === "number" ? Math.max(0, Math.trunc(rule.config.precision)) : undefined;
          const integer = rule.config?.integer === true;
          const decimalPlaces = String(numericValue).split(".")[1]?.length ?? 0;
          const stepBase = min ?? 0;
          const stepMatches = step === undefined || Math.abs((numericValue - stepBase) / step - Math.round((numericValue - stepBase) / step)) < 1e-9;
          if (!Number.isFinite(numericValue) || (min !== undefined && numericValue < min) ||
            (max !== undefined && numericValue > max) || (integer && !Number.isInteger(numericValue)) ||
            (precision !== undefined && decimalPlaces > precision) || !stepMatches) {
            throw new Error(message ?? "Value does not satisfy the numeric constraints.");
          }
        },
      }),
    }),
  ],
});
