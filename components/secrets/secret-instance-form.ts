import {
  PhisAddonSecretFieldFlag,
  PHIS_SECRET_INSTANCE_LABEL_MAX,
  type PhisAddonSecretKind,
  type PhisAddonSecretKindField,
  type PhisSecretInstanceInfo,
} from "@phis/contracts/addon";

import type { PhiFormDescriptor, PhiFormFieldDescriptor } from "../../types/form-descriptor";
import { createPhiFormId } from "../../types/form-id";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
} from "../forms/form-provider-contract";
import { PHI_SECRET_INSTANCE_DEFAULT_LABELS, fillPhiSecretInstanceText, type PhiSecretInstanceLabels } from "./secret-instance-labels";

/** The form's value keys. A kind's field `apiKey` is `field_apiKey`: the prefix cannot occur in a field name. */
const PHI_SECRET_INSTANCE_FORM_KEYS = {
  label: "label",
  /** Read only by the secret fields' placeholder: `stored` on a replace, empty on a create. Never a secret. */
  secretStatus: "secretStatus",
} as const;

const PHI_SECRET_INSTANCE_FORM_STATUS_STORED = "stored";

const FIELD_KEY_PREFIX = "field_";

export function phiSecretInstanceFormFieldKey(fieldName: string): string {
  return `${FIELD_KEY_PREFIX}${fieldName}`;
}

/** Whether a field of the kind has the bit. */
function hasFlag(field: PhisAddonSecretKindField, flag: number) {
  return (field.flags & flag) !== 0;
}

const phiSecretInstanceFieldIsPublic = (field: PhisAddonSecretKindField) =>
  hasFlag(field, PhisAddonSecretFieldFlag.Public);
const phiSecretInstanceFieldIsOptional = (field: PhisAddonSecretKindField) =>
  hasFlag(field, PhisAddonSecretFieldFlag.Optional);
const phiSecretInstanceFieldIsMultiline = (field: PhisAddonSecretKindField) =>
  hasFlag(field, PhisAddonSecretFieldFlag.Multiline);

const PHI_SECRET_INSTANCE_FORM_ID = createPhiFormId("@phis/ui", "secrets/instance");

function textOf(value: string) {
  return { kind: "literal", value } as const;
}

function buildKindField(
  field: PhisAddonSecretKindField,
  mode: "create" | "replace",
  labels: PhiSecretInstanceLabels,
): PhiFormFieldDescriptor {
  const isPublic = phiSecretInstanceFieldIsPublic(field);
  const multiline = phiSecretInstanceFieldIsMultiline(field);
  const base = {
    key: phiSecretInstanceFormFieldKey(field.name),
    label: textOf(field.label),
    ...(field.description ? { description: textOf(field.description) } : {}),
    ...(phiSecretInstanceFieldIsOptional(field) ? {} : {
      validation: [{
        providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required,
        message: textOf(fillPhiSecretInstanceText(labels.fieldRequired, field.label)),
      }],
    }),
  };
  const maxLength = field.maxLength === undefined ? {} : { maxLength: field.maxLength };
  if (isPublic) {
    // Not a secret: a plain input, prefilled on a replace.
    return {
      ...base,
      fieldProviderKey: multiline ? PHI_FORM_FIELD_PROVIDER_KEYS.textarea : PHI_FORM_FIELD_PROVIDER_KEYS.text,
      autoComplete: "off",
      config: { ...maxLength, ...(multiline ? { spellCheck: false } : {}) },
    };
  }
  return {
    ...base,
    // A secret is typed, never shown: a password input, or a text area for a key file, neither completed
    // nor spell-checked by the browser.
    fieldProviderKey: multiline ? PHI_FORM_FIELD_PROVIDER_KEYS.textarea : PHI_FORM_FIELD_PROVIDER_KEYS.password,
    autoComplete: multiline ? "off" : "new-password",
    config: { ...maxLength, ...(multiline ? { spellCheck: false } : {}) },
    ...(mode === "replace" ? {
      placeholderWhen: {
        when: {
          source: "form",
          valuePath: PHI_SECRET_INSTANCE_FORM_KEYS.secretStatus,
          operator: "equals",
          value: PHI_SECRET_INSTANCE_FORM_STATUS_STORED,
        },
        text: textOf(labels.stored),
      },
    } : {}),
  };
}

/**
 * The form of a kind, generated from its fields: the label of the instance, then each field in the kind's
 * order. A secret field is a password input (a text area, `autocomplete=off` and no spell checking, where
 * the kind says `Multiline`), a Public field a plain input. On a replace each secret field's empty input
 * says `stored` through `placeholderWhen`, which reads a status field and never a value.
 */
export function buildPhiSecretInstanceFormDescriptor(
  kind: Pick<PhisAddonSecretKind, "key" | "fields">,
  mode: "create" | "replace",
  labels: PhiSecretInstanceLabels = PHI_SECRET_INSTANCE_DEFAULT_LABELS,
): PhiFormDescriptor {
  return {
    schemaVersion: 1,
    key: PHI_SECRET_INSTANCE_FORM_ID,
    fields: [
      { key: PHI_SECRET_INSTANCE_FORM_KEYS.secretStatus, fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
      {
        key: PHI_SECRET_INSTANCE_FORM_KEYS.label,
        fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
        label: textOf(labels.fieldLabel),
        autoComplete: "off",
        config: { maxLength: PHIS_SECRET_INSTANCE_LABEL_MAX },
        validation: [{
          providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required,
          message: textOf(fillPhiSecretInstanceText(labels.fieldRequired, labels.fieldLabel)),
        }],
      },
      ...kind.fields.map((field) => buildKindField(field, mode, labels)),
    ],
    layout: { gap: { compact: "sm", medium: "base" } },
  };
}

/**
 * What the form starts with. A create starts empty. A replace starts with the label, the Public fields
 * as stored and the `stored` status -- and no secret field: not the value, not an empty stand-in the
 * server might have sent. Only names the kind declares Public are read from `publicFields`, so a name
 * that is a secret field there would still not appear.
 */
export function buildPhiSecretInstanceFormValues(
  kind: Pick<PhisAddonSecretKind, "fields">,
  instance: Pick<PhisSecretInstanceInfo, "label" | "publicFields"> | null,
): Record<string, unknown> {
  const values: Record<string, unknown> = {
    [PHI_SECRET_INSTANCE_FORM_KEYS.secretStatus]: instance ? PHI_SECRET_INSTANCE_FORM_STATUS_STORED : "",
    [PHI_SECRET_INSTANCE_FORM_KEYS.label]: instance?.label ?? "",
  };
  for (const field of kind.fields) {
    const key = phiSecretInstanceFormFieldKey(field.name);
    const stored = instance?.publicFields[field.name];
    values[key] = phiSecretInstanceFieldIsPublic(field) && typeof stored === "string" ? stored : "";
  }
  return values;
}

/**
 * The request body of a create or replace from what the form holds: every field of the kind by its
 * declared name (an empty optional one as an empty string, which Core clears), and the label. Nothing
 * else the form holds is sent.
 */
export function readPhiSecretInstanceFormRequest(
  kind: Pick<PhisAddonSecretKind, "fields">,
  values: Readonly<Record<string, unknown>>,
): { label: string; fields: Record<string, string> } {
  const fields: Record<string, string> = {};
  for (const field of kind.fields) {
    const value = values[phiSecretInstanceFormFieldKey(field.name)];
    fields[field.name] = typeof value === "string" ? value : "";
  }
  const label = values[PHI_SECRET_INSTANCE_FORM_KEYS.label];
  return { label: typeof label === "string" ? label.trim() : "", fields };
}
