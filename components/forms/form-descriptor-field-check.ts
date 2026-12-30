import { isPhiFormButtonField, type PhiFormDescriptor } from "@phis/contracts/forms";

import { readPhiFlagsFieldConfig } from "./flags-field";
import { readPhiMoneyFieldConfig } from "./money-field";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";
import { readPhiFormListFieldConfig } from "./list-field";
import {
  readPhiFormCalendarFieldConfig,
  readPhiFormDateTimeFieldConfig,
  readPhiFormTimeFieldConfig,
} from "./temporal-field";
import { readPhiFormDisplayFieldConfig } from "./display-field";
import { readPhiFormButtonFieldConfig } from "./button-field";
import { readPhiFormFieldSizing } from "./form-field-width";
import { collectPhiRuntimeValueConditions } from "../../types/runtime-condition";
import { readPhiFormPlaceholderWhen } from "./placeholder-when";

/**
 * What a Form's fields break of the rules their Controls read them by, as messages, checked where the
 * Form is made (owner, 2026-11-24) rather than when a Control throws on a live page:
 *
 * - a `money` field's config: exactly one of `currency`, `currencies`, `currencyField` or an
 *   `optionsProvider`, every currency stated an ISO 4217 code a payment accepts, the bounds whole minor
 *   units (`readPhiMoneyFieldConfig`); and a `currencyField` naming another field of the same Form;
 * - a `flags` field with options written out: each option's value a bit, none twice, and `requires`
 *   naming two of its options (`readPhiFlagsFieldConfig`). Options an Options Provider answers are only
 *   known once it answers, and are read by the Control then;
 * - an `emptyOption` only on a `select` field: the one Control that draws it, last after a line, and
 *   turns choosing it into no value (FORMS.md, "The empty option"). Any other would leave it undrawn.
 * - a `derive` only on a field that holds a text -- `text` or `hidden` of Core's types -- since a proposal
 *   is a slug (FORMS.md, "Derived fields"). That `from` names another field, one that derives nothing and,
 *   for `optionLabel`, one with options, is the contract's own parser's (`parsePhiFormDescriptor`).
 *   A field type of a Module is not judged here: only that Module knows what its field holds.
 * - a `list` field's config (`readPhiFormListFieldConfig`), and its entry fields as a level of their own,
 *   by these same rules; entry fields (`fields`) on a field of Core's that is no list, which nothing reads.
 * - a `date` or `datetime` field's `calendarAdapterKey`, an adapter key (`readPhiFormCalendarFieldConfig`), and a `datetime` field's
 *   `timeZone`, a zone `Intl` knows -- whether
 *   an active Module registers that adapter is the Area's to know; a `time` field's `seconds`; a `display`
 *   field's `format`, and no validation on it: it sends nothing, so a rule would only stop the submit;
 *   a `button` field's look (`readPhiFormButtonFieldConfig`), a description only beside a label, and no
 *   condition reading a button, which
 *   holds no value -- that it holds none of the rest is the contract parser's (`parsePhiFormDescriptor`).
 * - any field's `placeholderWhen` (`readPhiFormPlaceholderWhen`, FORMS.md "Placeholders that follow a value"):
 *   a condition and a Form text, reading other fields of the same Form;
 * - any field's own width, `sizing` (`readPhiFormFieldSizing`, FORMS.md "Control widths"): the
 *   shape a Table filter's takes, and none on a field whose Control has no width -- a checkbox, a switch.
 *
 * A validation rule naming a Provider nobody declares is refused by catalog construction, which knows
 * the Area's Providers (`plugins/runtime-modules/resolver.ts`); this check knows only the descriptor.
 * It runs at verify time, from `checkPhiPresetForms` (`@phis/ui/module/page-check`) in a package's tests
 * and phis-ui's own: a Site never loads it, and the Controls still read their configs strictly.
 */
const CORE_FIELD_PROVIDER_KEYS: ReadonlySet<string> = new Set(Object.values(PHI_FORM_FIELD_PROVIDER_KEYS));
const DERIVED_TEXT_FIELD_PROVIDER_KEYS: ReadonlySet<string> = new Set([
  PHI_FORM_FIELD_PROVIDER_KEYS.text,
  PHI_FORM_FIELD_PROVIDER_KEYS.hidden,
]);

export function checkPhiFormDescriptorFields(
  descriptor: Pick<PhiFormDescriptor, "fields" | "submit">,
  within = "",
): string[] {
  const findings: string[] = [];
  const keys = new Set(descriptor.fields.map((field) => field.key));
  const buttonKeys = new Set(descriptor.fields.filter(isPhiFormButtonField).map((field) => field.key));
  for (const field of descriptor.fields) {
    const where = `Field "${within}${field.key}"`;
    if (field.fields && CORE_FIELD_PROVIDER_KEYS.has(field.fieldProviderKey) &&
      field.fieldProviderKey !== PHI_FORM_FIELD_PROVIDER_KEYS.list) {
      findings.push(`${where} has entry fields, which only a list field edits.`);
    }
    if (field.emptyOption && field.fieldProviderKey !== PHI_FORM_FIELD_PROVIDER_KEYS.select) {
      findings.push(`${where} declares an emptyOption, which only a select field draws.`);
    }
    if (field.derive && CORE_FIELD_PROVIDER_KEYS.has(field.fieldProviderKey) &&
      !DERIVED_TEXT_FIELD_PROVIDER_KEYS.has(field.fieldProviderKey)) {
      findings.push(`${where} derives a slug, which only a text or hidden field holds.`);
    }
    try {
      if (field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.money) {
        const money = readPhiMoneyFieldConfig(field.config, { hasOptionsProvider: field.optionsProvider != null });
        if (money.currencyField !== undefined && (money.currencyField === field.key || !keys.has(money.currencyField))) {
          findings.push(`${where} takes its currency from "${money.currencyField}", which is no other field of its Form.`);
        }
      } else if (field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.flags && field.options && !field.optionsProvider) {
        readPhiFlagsFieldConfig(field.config, field.options);
      } else if (field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.list) {
        readPhiFormListFieldConfig(field);
        findings.push(...checkPhiFormDescriptorFields({ fields: field.fields ?? [] }, `${within}${field.key}.`));
      } else if (field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.date ||
        field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.datetime) {
        readPhiFormCalendarFieldConfig(field.config);
        if (field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.datetime) readPhiFormDateTimeFieldConfig(field.config);
      } else if (field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.time) {
        readPhiFormTimeFieldConfig(field.config);
      } else if (field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.display) {
        readPhiFormDisplayFieldConfig(field.config);
        if (field.validation?.length) findings.push(`${where} is a display field, which sends nothing and validates nothing.`);
      } else if (field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.button) {
        readPhiFormButtonFieldConfig(field.config);
        if (field.description && !field.label) findings.push(`${where} is a button with a description and no label, which the description stands beside.`);
      }
    } catch (error) {
      findings.push(`${where}: ${error instanceof Error ? error.message : String(error)}`);
    }
    try {
      const placeholderWhen = readPhiFormPlaceholderWhen(field);
      if (placeholderWhen) {
        for (const condition of collectPhiRuntimeValueConditions(placeholderWhen.when)) {
          if (condition.source === "form" && (condition.valuePath.split(".")[0] ?? "") === field.key) {
            findings.push(`${where}: placeholderWhen reads the field itself; a placeholder shows only while it is empty.`);
          } else if (condition.source === "form" && buttonKeys.has(condition.valuePath.split(".")[0] ?? "")) {
            findings.push(`${where}: placeholderWhen reads "${condition.valuePath}", a button, which holds no value.`);
          } else if (condition.source === "form" && !keys.has(condition.valuePath.split(".")[0] ?? "")) {
            findings.push(`${where}: placeholderWhen reads "${condition.valuePath}", which is no field of its Form.`);
          }
        }
      }
    } catch (error) {
      findings.push(`${where}: ${error instanceof Error ? error.message : String(error)}`);
    }
    const conditions: [string, Parameters<typeof collectPhiRuntimeValueConditions>[0]][] = [
      ["visibleWhen", field.visibleWhen],
      ["disabledWhen", field.disabledWhen],
      ...(field.options ?? []).map((option, index): [string, Parameters<typeof collectPhiRuntimeValueConditions>[0]] => [`options[${index}].disabledWhen`, option.disabledWhen]),
    ];
    for (const [name, expression] of conditions) {
      for (const condition of collectPhiRuntimeValueConditions(expression)) {
        const read = condition.source === "form" ? (condition.valuePath.split(".")[0] ?? "") : null;
        if (read !== null && buttonKeys.has(read)) {
          findings.push(`${where}: ${name} reads "${condition.valuePath}", a button, which holds no value.`);
        }
      }
    }
    try {
      readPhiFormFieldSizing(field);
    } catch (error) {
      findings.push(`${where}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  for (const condition of collectPhiRuntimeValueConditions(descriptor.submit?.disabledWhen)) {
    if (condition.source === "form" && buttonKeys.has(condition.valuePath.split(".")[0] ?? "")) {
      findings.push(`Submit: disabledWhen reads "${condition.valuePath}", a button, which holds no value.`);
    }
  }
  return findings;
}
