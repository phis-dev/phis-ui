import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import type { PhiFormDescriptor, PhiFormFieldDescriptor } from "../../../types";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { phiFormLabel as label, phiFormRequired as required } from "../../../components/forms/form-descriptor-text";
import {
  PHI_TAXES_FORM_IDS,
  PHI_TAXES_PROFILE_SCOPES,
  PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_TAXES_RUNTIME_MODULE_ID,
} from "./ids";
import { PHI_TAXES_FORM_HANDLER_KEYS } from "./form-providers";
import { PHI_TAXES_REGISTRATION_KINDS } from "./data-providers";

const LABEL_SET_KEY = "@phis/ui/modules/taxes/labels/forms" as const;

/*
 * A day as Core takes it: `YYYY-MM-DD` in the Site's time zone. The Forms have no date-only field -- the
 * `datetime` field holds an instant -- so a day is typed and held to the shape here, and Core checks it
 * again.
 */
const DAY_PATTERN = "^\\d{4}-\\d{2}-\\d{2}$";

/** The kinds of registration Core knows (`PhisTaxRegistrationKind`), in English. */
const REGISTRATION_KIND_TEXTS = {
  domestic: "Domestic",
  "oss-union": "OSS, Union scheme",
  "oss-non-union": "OSS, non-Union scheme",
  ioss: "IOSS",
  state: "State",
  other: "Other",
} as const satisfies Record<(typeof PHI_TAXES_REGISTRATION_KINDS)[number], string>;

/** Shown and sent as it stands. */
const FIXED = { disabled: true } as const;

const hidden = (key: string, initialValue?: string): PhiFormFieldDescriptor => ({
  key,
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden,
  ...(initialValue === undefined ? {} : { initialValue }),
});

const day = (key: string, labelKey: string, text: string, hint: string, optional = false): PhiFormFieldDescriptor => ({
  key,
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
  label: label(labelKey, text),
  description: label(`${labelKey}_hint`, hint),
  placeholder: label("day_placeholder", "YYYY-MM-DD"),
  // An optional day Core takes as `null` when none is given, never as absent.
  ...(optional ? { initialValue: null } : {}),
  validation: [
    ...(optional ? [] : required("day_required", "Enter the day.")),
    {
      providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.pattern,
      message: label("day_pattern", "A day as YYYY-MM-DD."),
      config: { source: DAY_PATTERN },
    },
  ],
});

/** The record's own line, shown so the dialog says which row, change or registration it acts on. */
const summary = (key: string, labelKey: string, text: string): PhiFormFieldDescriptor => ({
  key,
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
  label: label(labelKey, text),
  config: FIXED,
});

const ratesProfile = (hintKey: string, hint: string): PhiFormFieldDescriptor => ({
  key: "profile",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
  label: label("profile", "Rates profile"),
  description: label(hintKey, hint),
  optionsProvider: {
    providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.profiles,
    params: { scope: PHI_TAXES_PROFILE_SCOPES.rates },
  },
  validation: required("profile_required", "Choose a rates profile."),
});

/**
 * A close proposal of a rate row (`POST .../profiles/{profile}/changes` with `{ kind: "close", rateId,
 * validTo }`), opened on the row: nothing of the table changes until a person confirms it.
 */
const CHANGE_CLOSE_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TAXES_FORM_IDS.changeClose,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    hidden("profile"),
    hidden("kind", "close"),
    hidden("rateId"),
    summary("summary", "row", "Row"),
    day("validTo", "valid_to", "Last day", "The last day the row applies. The change waits for a person's confirmation."),
  ],
};

/**
 * A proposal confirmed on another day than proposed (`POST .../changes/{id}/confirm` with `{ effectiveOn }`),
 * opening on the day proposed. Confirming as proposed is the row's own act; this is the correction.
 */
const CHANGE_CONFIRM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TAXES_FORM_IDS.changeConfirm,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    hidden("id"),
    summary("summary", "proposal", "Proposal"),
    day(
      "effectiveOn",
      "effective_on",
      "Confirm from",
      "The day it applies from instead. Sales already recorded at the old row since then stay as recorded: correcting them is the accountant's decision.",
    ),
  ],
};

/** A proposal rejected with its reason (`POST .../changes/{id}/reject` with `{ reason }`). */
const CHANGE_REJECT_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TAXES_FORM_IDS.changeReject,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    hidden("id"),
    summary("summary", "proposal", "Proposal"),
    {
      key: "reason",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.textarea,
      label: label("reason", "Reason"),
      description: label("reason_hint", "Kept with the change in the log."),
      validation: [
        ...required("reason_required", "Say why the change is rejected."),
        {
          providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.maxLength,
          message: label("reason_length", "At most 500 characters."),
          config: { max: 500 },
        },
      ],
    },
  ],
};

/**
 * Registrations of a rates profile, one per jurisdiction named
 * (`POST .../profiles/{profile}/registrations` with `{ jurisdictions, kind, taxId, activeFrom, expiresAt }`).
 */
const REGISTRATION_ADD_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TAXES_FORM_IDS.registrationAdd,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    ratesProfile("registration_profile_hint", "The profile whose taxable rows the registrations allow."),
    {
      key: "jurisdictions",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.multiSelect,
      label: label("jurisdictions", "Jurisdictions"),
      description: label("jurisdictions_hint", "Each one an ISO code, with its region where it has one: DE, US-CA. One registration each."),
      config: { allowCustom: true },
      initialValue: [],
      // Core holds each to an ISO code with its optional region and answers the one it refuses.
      validation: required("jurisdictions_required", "Name at least one jurisdiction."),
    },
    {
      key: "kind",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("registration_kind", "Kind"),
      initialValue: "domestic",
      options: PHI_TAXES_REGISTRATION_KINDS.map((kind) => ({
        value: kind,
        label: label(`registration_kind_${kind.replaceAll("-", "_")}`, REGISTRATION_KIND_TEXTS[kind]),
      })),
      validation: required("registration_kind_required", "Choose the kind of registration."),
    },
    {
      key: "taxId",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("tax_id", "Tax ID"),
      description: label("tax_id_hint", "As printed on invoices, at most 64 characters. Leave it empty where there is none."),
      initialValue: null,
    },
    day("activeFrom", "active_from", "Active from", "The first day the registration counts."),
    day("expiresAt", "expires_at", "Ends", "The last day it counts. Leave it empty while it has no end.", true),
  ],
};

/**
 * A registration ended on a day (`POST .../profiles/{profile}/registrations/{id}/end` with `{ expiresAt }`).
 * Core refuses while a taxable row of its jurisdiction would be left without one: close the row first.
 */
const REGISTRATION_END_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TAXES_FORM_IDS.registrationEnd,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    hidden("profile"),
    hidden("id"),
    summary("jurisdiction", "jurisdiction", "Jurisdiction"),
    day("expiresAt", "ends_on", "Ends", "The last day it counts. A taxable row of its jurisdiction must end first."),
  ],
};

/**
 * A source's preset imported into a rates profile, all rows or none
 * (`POST .../profiles/{profile}/import` with `{ source, preset, from, sourced }`): every row a change the
 * person proposes and confirms at once.
 */
const PRESET_IMPORT_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TAXES_FORM_IDS.presetImport,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    hidden("source"),
    hidden("preset"),
    summary("label", "preset", "Preset"),
    ratesProfile("import_profile_hint", "The profile the rows are written into, all of them or none."),
    day("from", "valid_from", "Valid from", "Replaces the rows' own day. Leave it empty to keep the day the preset states.", true),
    {
      key: "sourced",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.checkbox,
      label: label("sourced", "Follow the rate sources"),
      description: label("sourced_hint", "A change a rate source reports for these rows is proposed for a person to confirm."),
      initialValue: true,
    },
  ],
};

/** How many days apart the rate sources are asked (`PUT /api/site/settings/taxes/sources/schedule`, Admin only). */
const SCHEDULE_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TAXES_FORM_IDS.schedule,
  labelSetKey: LABEL_SET_KEY,
  fields: [{
    key: "everyDays",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.number,
    label: label("every_days", "Asked every"),
    description: label("every_days_hint", "How many days apart the job asks the rate sources. Check now asks them at once."),
    // The unit belongs to the value, not to the label.
    config: { step: 1, precision: 0, prefix: label("every_days_unit", "days") },
    validation: [
      ...required("every_days_required", "Enter how many days apart."),
      {
        providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.number,
        message: label("every_days_invalid", "A whole number of days from 1 to 366."),
        config: { min: 1, max: 366, integer: true },
      },
    ],
  }],
};

const loadLabels = createPhiFormLabelSetLoader(
  () => import("./labels").then((module) => module.getPhiTaxesFormLabels),
);

const form = (
  formId: (typeof PHI_TAXES_FORM_IDS)[keyof typeof PHI_TAXES_FORM_IDS],
  descriptor: PhiFormDescriptor,
  submitHandlerKey: (typeof PHI_TAXES_FORM_HANDLER_KEYS)[keyof typeof PHI_TAXES_FORM_HANDLER_KEYS],
  title: string,
  description: string,
) => definePhiRuntimeModuleForm({
  ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
  areas: ["accounting"],
  formId,
  version: 1,
  flags: 0,
  title,
  description,
  category: "forms",
  tags: ["taxes"],
  descriptor,
  submitHandlerKey,
  loadLabels,
});

export const PHI_TAXES_RUNTIME_MODULE_FORMS = [
  form(PHI_TAXES_FORM_IDS.changeClose, CHANGE_CLOSE_DESCRIPTOR, PHI_TAXES_FORM_HANDLER_KEYS.changeClose,
    "Propose closing a tax rate row", "The last day a rate row applies, proposed for a person to confirm."),
  form(PHI_TAXES_FORM_IDS.changeConfirm, CHANGE_CONFIRM_DESCRIPTOR, PHI_TAXES_FORM_HANDLER_KEYS.changeConfirm,
    "Confirm a tax rate change on another day", "A proposed change confirmed from a corrected day."),
  form(PHI_TAXES_FORM_IDS.changeReject, CHANGE_REJECT_DESCRIPTOR, PHI_TAXES_FORM_HANDLER_KEYS.changeReject,
    "Reject a tax rate change", "A proposed change rejected, with the reason kept in the log."),
  form(PHI_TAXES_FORM_IDS.registrationAdd, REGISTRATION_ADD_DESCRIPTOR, PHI_TAXES_FORM_HANDLER_KEYS.registrationAdd,
    "Add tax registrations", "Registrations of a rates profile, one per jurisdiction."),
  form(PHI_TAXES_FORM_IDS.registrationEnd, REGISTRATION_END_DESCRIPTOR, PHI_TAXES_FORM_HANDLER_KEYS.registrationEnd,
    "End a tax registration", "The last day a registration counts."),
  form(PHI_TAXES_FORM_IDS.presetImport, PRESET_IMPORT_DESCRIPTOR, PHI_TAXES_FORM_HANDLER_KEYS.presetImport,
    "Import a tax rate preset", "A rate source's preset written into a rates profile, all rows or none."),
  form(PHI_TAXES_FORM_IDS.schedule, SCHEDULE_DESCRIPTOR, PHI_TAXES_FORM_HANDLER_KEYS.schedule,
    "Rate source schedule", "How many days apart the rate sources are asked."),
] as const;
