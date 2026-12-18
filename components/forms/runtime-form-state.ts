import { isPhiRecord } from "../../helpers/is-record";

export type PhiRuntimeFormValuesSignalValue = { values: Record<string, unknown> };
export type PhiRuntimeFormFieldSignalValue = { fieldKey: string; value: unknown };
export type PhiRuntimeFormValiditySignalValue = {
  valid: boolean;
  errors: Record<string, readonly string[]>;
};
export type PhiRuntimeFormTouchedSignalValue = { fieldKeys: readonly string[] };

export function readPhiRuntimeFormValuesSignalValue(value: unknown): PhiRuntimeFormValuesSignalValue | null {
  return isPhiRecord(value) && isPhiRecord(value.values) ? { values: value.values } : null;
}

/**
 * Words for one field, already translated by whoever sent them: `label` is its label, `controlLabel` a
 * `button` field's words (or a checkbox's), `description` its help. A property left out, or `null`, is the
 * descriptor's own text.
 */
export type PhiFormFieldTextOverride = {
  label?: string;
  controlLabel?: string;
  description?: string;
};
/** A key's entry replaces what was set for it; `null` takes it back to the descriptor's text. */
export type PhiRuntimeFormLabelsSignalValue = { labels: Record<string, PhiFormFieldTextOverride | null> };

const PHI_FORM_FIELD_TEXT_KEYS = ["label", "controlLabel", "description"] as const;

/**
 * Read strictly: a value of the wrong kind -- a non-record, an entry that is neither a record nor `null`,
 * a property that is neither a string nor `null` -- is refused as a whole and the Form keeps what it
 * showed, never half of it. A `null` entry or property restores the descriptor's text.
 */
export function readPhiRuntimeFormLabelsSignalValue(value: unknown): PhiRuntimeFormLabelsSignalValue | null {
  if (!isPhiRecord(value) || !isPhiRecord(value.labels)) return null;
  const labels: Record<string, PhiFormFieldTextOverride | null> = {};
  for (const [fieldKey, entry] of Object.entries(value.labels)) {
    if (entry === null) {
      labels[fieldKey] = null;
      continue;
    }
    if (!isPhiRecord(entry)) return null;
    const text: PhiFormFieldTextOverride = {};
    for (const [property, words] of Object.entries(entry)) {
      if (!(PHI_FORM_FIELD_TEXT_KEYS as readonly string[]).includes(property)) return null;
      if (words === null || words === undefined) continue;
      if (typeof words !== "string") return null;
      text[property as keyof PhiFormFieldTextOverride] = words;
    }
    labels[fieldKey] = Object.keys(text).length > 0 ? text : null;
  }
  return { labels };
}

export function readPhiRuntimeFormFieldSignalValue(value: unknown): PhiRuntimeFormFieldSignalValue | null {
  return isPhiRecord(value) && typeof value.fieldKey === "string" && value.fieldKey.trim()
    ? { fieldKey: value.fieldKey, value: value.value }
    : null;
}

export function readPhiRuntimeFormValiditySignalValue(value: unknown): PhiRuntimeFormValiditySignalValue | null {
  if (!isPhiRecord(value) || typeof value.valid !== "boolean" || !isPhiRecord(value.errors)) {
    return null;
  }
  const errors = Object.fromEntries(
    Object.entries(value.errors).flatMap(([key, messages]) =>
      Array.isArray(messages) && messages.every((message) => typeof message === "string")
        ? [[key, messages as string[]]]
        : []),
  );
  return { valid: value.valid, errors };
}

export function readPhiRuntimeFormTouchedSignalValue(value: unknown): PhiRuntimeFormTouchedSignalValue | null {
  return isPhiRecord(value) && Array.isArray(value.fieldKeys) &&
    value.fieldKeys.every((fieldKey) => typeof fieldKey === "string")
    ? { fieldKeys: value.fieldKeys }
    : null;
}
