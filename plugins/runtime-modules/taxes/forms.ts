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
import type { PhisTaxRateTaxability } from "@phis/contracts/taxes";
import type { PhisPaymentTaxCategory } from "@phis/contracts/payments";

const LABEL_SET_KEY = "@phis/ui/modules/taxes/labels/forms" as const;

/** The kinds of registration Core knows (`PhisTaxRegistrationKind`), in English. */
const REGISTRATION_KIND_TEXTS = {
  domestic: "Domestic",
  "oss-union": "OSS, Union scheme",
  "oss-non-union": "OSS, non-Union scheme",
  ioss: "IOSS",
  state: "State",
  other: "Other",
} as const satisfies Record<(typeof PHI_TAXES_REGISTRATION_KINDS)[number], string>;

/** What a rate row can be (`PhisTaxRateTaxability`), in English. */
const RATE_TAXABILITY_TEXTS = {
  taxable: "Taxable",
  "zero-rated": "Zero-rated",
  exempt: "Exempt",
  "outside-scope": "Outside scope",
} as const satisfies Record<PhisTaxRateTaxability, string>;

/** The tax categories a row applies to (`PhisPaymentTaxCategory`), and `*` for all of them. */
const RATE_CATEGORY_TEXTS = {
  "*": "Every category",
  general: "General",
  "reduced-goods": "Reduced-rate goods",
  "digital-goods": "Digital goods",
  "digital-service": "Digital service",
  service: "Service",
  shipping: "Shipping",
  exempt: "Exempt",
} as const satisfies Record<PhisPaymentTaxCategory | "*", string>;

/** The marks a row may carry, as Core takes them in a proposal (`flags`, string[]). */
const RATE_FLAG_TEXTS = {
  "reverse-charge": "Reverse charge for a business with a valid tax ID",
  sourced: "Follow the rate sources",
} as const;

const hidden = (key: string, initialValue?: string): PhiFormFieldDescriptor => ({
  key,
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden,
  ...(initialValue === undefined ? {} : { initialValue }),
});

/**
 * A day as Core takes it: `YYYY-MM-DD` in the Site's time zone, picked on the `date` field, which sends
 * `null` for none -- the way Core reads an optional day.
 */
const day = (key: string, labelKey: string, text: string, hint: string, optional = false): PhiFormFieldDescriptor => ({
  key,
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.date,
  label: label(labelKey, text),
  description: label(`${labelKey}_hint`, hint),
  ...(optional ? {} : { validation: required("day_required", "Choose the day.") }),
});

const choice = <const TValue extends string>(texts: Record<TValue, string>, prefix: string) =>
  (Object.entries(texts) as [TValue, string][]).map(([value, text]) => ({
    value,
    label: label(`${prefix}_${value === "*" ? "any" : value.replaceAll("-", "_")}`, text),
  }));

/** A rate as Core shows it: per cent, at most three decimals ("8.1"). */
const rate = (optional: boolean): PhiFormFieldDescriptor => ({
  key: "rate",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
  label: label("rate", "Rate"),
  description: label("rate_hint", "Per cent, at most three decimals: 8.1. 0 for every taxability but taxable."),
  validation: [
    ...(optional ? [] : required("rate_required", "Enter the rate.")),
    {
      providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.pattern,
      message: label("rate_pattern", "A number of per cent with at most three decimals: 8.1."),
      config: { source: "^\\d{1,3}(\\.\\d{1,3})?$" },
    },
  ],
});

const taxability = (optional: boolean): PhiFormFieldDescriptor => ({
  key: "taxability",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
  label: label("taxability", "Taxability"),
  options: choice(RATE_TAXABILITY_TEXTS, "taxability"),
  ...(optional ? {} : { initialValue: "taxable", validation: required("taxability_required", "Choose the taxability.") }),
});

const textField = (key: string, labelKey: string, fallback: string, hint: string, optional: boolean): PhiFormFieldDescriptor => ({
  key,
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
  label: label(labelKey, fallback),
  description: label(`${labelKey}_hint`, hint),
  ...(optional ? {} : { validation: required(`${labelKey}_required`, `Enter the ${fallback.toLowerCase()}.`) }),
});

/** The row's marks as Core takes them: the list of `reverse-charge` and `sourced` that apply. */
const flags: PhiFormFieldDescriptor = {
  key: "flags",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.checkboxGroup,
  label: label("flags", "Marks"),
  options: choice(RATE_FLAG_TEXTS, "flag"),
  initialValue: [],
};

/**
 * The record's own line, shown so the dialog says which row, change, registration or preset it acts on:
 * a `display` field, which the submit leaves out, so Core gets only the fields its route names.
 */
const summary = (key: string, labelKey: string, text: string): PhiFormFieldDescriptor => ({
  key,
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.display,
  label: label(labelKey, text),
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

/*
 * The proposals of a rates profile's table (`POST .../profiles/{profile}/changes`), each a change that waits
 * for a person's confirmation on the Changes page: nothing of the table changes before. Core takes flat
 * fields and refuses any field a kind does not name, so a line naming the row is a `display` field
 * (`summary`), which is never sent.
 */

/**
 * A new row (`{ kind: "open", country, region, category, taxability, rate, jurisdiction, label, flags,
 * validFrom, validTo }`), proposed from the Rates table. An empty region is the whole country, which Core
 * reads from `""` as from `null`.
 */
const CHANGE_OPEN_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TAXES_FORM_IDS.changeOpen,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    ratesProfile("open_profile_hint", "The profile whose table the row is proposed for."),
    hidden("kind", "open"),
    {
      ...textField("country", "country", "Country", "The customer's country, an ISO code: DE. * for every country.", false),
      validation: [
        ...required("country_required", "Enter the country."),
        {
          providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.pattern,
          message: label("country_pattern", "An ISO code of two capitals, or *."),
          config: { source: "^([A-Z]{2}|\\*)$" },
        },
      ],
    },
    textField("region", "region", "Region", "A subdivision with its country: US-CA. Empty for the whole country.", true),
    {
      key: "category",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("category", "Category"),
      options: choice(RATE_CATEGORY_TEXTS, "category"),
      initialValue: "general",
      validation: required("category_required", "Choose the category."),
    },
    taxability(false),
    rate(false),
    textField("jurisdiction", "rate_jurisdiction", "Jurisdiction", "Who the tax is owed to, an ISO code with its region where it has one: DE, US-CA.", false),
    textField("label", "rate_label", "Label", "As printed on invoices: MwSt., VAT.", false),
    flags,
    day("validFrom", "valid_from_row", "Valid from", "The first day the row applies."),
    day("validTo", "valid_to_row", "Valid to", "The last day it applies. Leave it empty while it has no end.", true),
  ],
};

/**
 * A row replaced from a day (`{ kind: "replace", rateId, validFrom, rate?, taxability?, label?, jurisdiction?,
 * flags? }`), opened on the row with its values: the row ends the day before, and a new one with what the
 * Form says applies from that day. A value left as it was stays the row's.
 */
const CHANGE_REPLACE_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TAXES_FORM_IDS.changeReplace,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    hidden("profile"),
    hidden("kind", "replace"),
    hidden("rateId"),
    summary("summary", "row", "Row"),
    day("validFrom", "replace_from", "From", "The first day the changed row applies; the row ends the day before."),
    taxability(true),
    rate(true),
    textField("jurisdiction", "rate_jurisdiction", "Jurisdiction", "Who the tax is owed to, an ISO code with its region where it has one: DE, US-CA.", true),
    textField("label", "rate_label", "Label", "As printed on invoices: MwSt., VAT.", true),
    flags,
  ],
};

/** A row closed on a day (`{ kind: "close", rateId, validTo }`), opened on the row. */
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

/** How many days apart the rate sources are asked (`PUT /api/site/settings/taxes/sources/schedule`, a Manager of Accounting and the Admin). */
const SCHEDULE_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_TAXES_FORM_IDS.schedule,
  labelSetKey: LABEL_SET_KEY,
  fields: [{
    key: "everyDays",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.number,
    label: label("every_days", "Check every"),
    description: label("every_days_hint", "How many days apart the job checks the rate sources. Check now checks them at once."),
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
  form(PHI_TAXES_FORM_IDS.changeOpen, CHANGE_OPEN_DESCRIPTOR, PHI_TAXES_FORM_HANDLER_KEYS.changeOpen,
    "Propose a new tax rate row", "A new row of a rates profile, proposed for a person to confirm."),
  form(PHI_TAXES_FORM_IDS.changeReplace, CHANGE_REPLACE_DESCRIPTOR, PHI_TAXES_FORM_HANDLER_KEYS.changeReplace,
    "Propose a change of a tax rate row", "A rate row replaced from a day, proposed for a person to confirm."),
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
