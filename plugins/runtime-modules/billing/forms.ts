import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import type { PhiFormDescriptor, PhiFormFieldDescriptor } from "../../../types";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { PHIS_BILLING_CUSTOMER_NUMBER_SERIES_KEY } from "@phis/contracts/billing";
import { phiFormLabel as label, phiFormRequired as required } from "../../../components/forms/form-descriptor-text";
import {
  PHI_BILLING_FORM_IDS,
  PHI_BILLING_NEXT_NUMBER_FIELD_PROVIDER_KEY,
  PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_BILLING_RUNTIME_MODULE_ID,
} from "./ids";
import { PHI_BILLING_FORM_HANDLER_KEYS } from "./form-providers";

const LABEL_SET_KEY = "@phis/ui/modules/billing/labels/series-form" as const;
const DOCUMENT_LABEL_SET_KEY = "@phis/ui/modules/billing/labels/document-forms" as const;

/** Core's rule for a series key (phis-server `src/lib/billing/series.ts`), said here so the field answers first. */
const SERIES_KEY_PATTERN = "^[a-z0-9][a-z0-9-]{0,63}$";

/** Shown and sent as it stands; what may change of a series is Core's to say, and these never do here. */
const FIXED = { disabled: true } as const;

const keyField = (fixed: boolean): PhiFormFieldDescriptor => ({
  key: "key",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
  label: label("fields.key", "Key"),
  description: label(
    "fields.keyHint",
    "What an issuing Add-on names: invoice, credit-note, reminder; customer is the site's customer numbers. At most one open series per key.",
  ),
  ...(fixed ? { config: FIXED } : {
    validation: [
      ...required("fields.keyRequired", "A key is required."),
      {
        providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.pattern,
        message: label("fields.keyPattern", "Lower-case letters, digits and hyphens, starting with a letter or digit."),
        config: { source: SERIES_KEY_PATTERN },
      },
    ],
  }),
});

const LABEL_FIELD: PhiFormFieldDescriptor = {
  key: "label",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
  label: label("fields.label", "Label"),
  description: label("fields.labelHint", "For people: Invoices from 2027."),
  validation: required("fields.labelRequired", "A label is required."),
};

/*
 * Not required here: the customer number series (key `customer`) names none, every other series at least
 * one. Core says which on save, in the words of the rule broken.
 */
const KINDS_FIELD: PhiFormFieldDescriptor = {
  key: "kinds",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.multiSelect,
  label: label("fields.kinds", "Kinds"),
  description: label(
    "fields.kindsHint",
    "The documents numbered from it, at least one; none for the customer numbers. Once it has numbered one, kinds can only be added.",
  ),
  initialValue: [],
  options: [
    { value: "invoice", label: label("kinds.invoice", "Invoice") },
    { value: "credit-note", label: label("kinds.creditNote", "Credit note") },
    { value: "reminder", label: label("kinds.reminder", "Reminder") },
  ],
};

const templateField = (fixed: boolean): PhiFormFieldDescriptor => ({
  key: "template",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
  label: label("fields.template", "Template"),
  description: fixed
    ? label("fields.templateFixedHint", "A template never changes once it numbers anything: replace the series to number differently.")
    : label(
      "fields.templateHint",
      "Text and the serial {xxxxx} (as many x as its least digits), with {YYYY}, {YY} and {MM} for the year and month: PHI-{YY}{xxxxx}.",
    ),
  ...(fixed ? { config: FIXED } : { validation: required("fields.templateRequired", "A template is required.") }),
});

const resetField = (fixed: boolean): PhiFormFieldDescriptor => ({
  key: "reset",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
  label: label("fields.reset", "Starts again"),
  description: label("fields.resetHint", "Every year: the serial starts at 1 on 1 January; the template then needs {YYYY} or {YY}."),
  initialValue: "none",
  options: [
    { value: "none", label: label("resets.none", "Never") },
    { value: "yearly", label: label("resets.yearly", "Every year") },
  ],
  ...(fixed ? { config: FIXED } : { validation: required("fields.resetRequired", "Choose when the serial starts again.") }),
});

const SOURCES_FIELD: PhiFormFieldDescriptor = {
  key: "sources",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.multiSelect,
  label: label("fields.sources", "Allowed Add-ons"),
  description: label("fields.sourcesHint", "The installed Add-ons that issue documents and may number from this series."),
  initialValue: [],
  optionsProvider: { providerKey: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.issuers },
};

/** The next number, as Core answers it for the template and reset the Form holds now. */
const NEXT_PREVIEW_FIELD: PhiFormFieldDescriptor = {
  key: "next",
  fieldProviderKey: PHI_BILLING_NEXT_NUMBER_FIELD_PROVIDER_KEY,
  label: label("fields.next", "Next number"),
  description: label("fields.nextHint", "What the next document would be numbered now. Nothing is reserved."),
  optionsProvider: {
    providerKey: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.nextNumber,
    dependencies: [
      { param: "template", source: "form", valuePath: "template", required: true },
      { param: "reset", source: "form", valuePath: "reset", required: true },
    ],
  },
};

/**
 * The series' next number as its record has it: its counter, not the template's first. Only shown -- the
 * change (`PATCH .../billing-series/{id}`) takes `label`, `kinds` and `sources` -- so a `display` field,
 * which the submit leaves out.
 */
const NEXT_RECORD_FIELD: PhiFormFieldDescriptor = {
  key: "next",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.display,
  label: label("fields.next", "Next number"),
  description: label("fields.nextHint", "What the next document would be numbered now. Nothing is reserved."),
};

const hidden = (key: string): PhiFormFieldDescriptor => ({ key, fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden });

/** The customer numbers' next number: the same preview, said of a person. */
const CUSTOMER_NEXT_PREVIEW_FIELD: PhiFormFieldDescriptor = {
  ...NEXT_PREVIEW_FIELD,
  description: label("fields.customerNextHint", "What the next person without a customer number would be given now. Nothing is reserved."),
};

/**
 * The site's customer number series (`POST /api/site/accounting/billing-series` with the key `customer`):
 * label, template and reset, and the number it would give first. It numbers people, not documents -- no
 * kinds, no Add-ons -- and every member is given a number from it once, kept for good. Core refuses it
 * where one is open already; that one is replaced instead.
 */
const SERIES_CUSTOMER_CREATE_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_BILLING_FORM_IDS.seriesCustomerCreate,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    { ...hidden("key"), initialValue: PHIS_BILLING_CUSTOMER_NUMBER_SERIES_KEY },
    { ...LABEL_FIELD, initialValue: "Customer numbers" },
    templateField(false),
    { ...resetField(false), initialValue: "yearly" },
    CUSTOMER_NEXT_PREVIEW_FIELD,
  ],
};

/**
 * A new series (`POST /api/site/accounting/billing-series`): its key, label, kinds, template, reset and
 * Add-ons, and the number it would give first. Core validates the template on save as the preview does,
 * and refuses a key that already has an open series.
 */
const SERIES_CREATE_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_BILLING_FORM_IDS.seriesCreate,
  labelSetKey: LABEL_SET_KEY,
  fields: [keyField(false), LABEL_FIELD, KINDS_FIELD, templateField(false), resetField(false), NEXT_PREVIEW_FIELD, SOURCES_FIELD],
};

/**
 * A series' label, kinds and Add-ons (`PATCH .../billing-series/{id}`); its key, template and reset are
 * shown and stay as they are -- a series is replaced to number differently.
 */
const SERIES_EDIT_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_BILLING_FORM_IDS.seriesEdit,
  labelSetKey: LABEL_SET_KEY,
  fields: [hidden("id"), keyField(true), LABEL_FIELD, KINDS_FIELD, templateField(true), resetField(true), NEXT_RECORD_FIELD, SOURCES_FIELD],
};

/**
 * A new series in place of one (`POST .../billing-series` with `replaces`): the same key, a template and
 * reset of its own; Core closes the series it replaces in the same step, and issuing numbers from the new
 * one at once.
 */
const SERIES_REPLACE_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_BILLING_FORM_IDS.seriesReplace,
  labelSetKey: LABEL_SET_KEY,
  fields: [hidden("replaces"), keyField(true), LABEL_FIELD, KINDS_FIELD, templateField(false), resetField(false), NEXT_PREVIEW_FIELD, SOURCES_FIELD],
};

/** The line of the document a dialog acts on, and its amounts: shown, never sent. */
const show = (key: "document" | "total" | "open", text: string): PhiFormFieldDescriptor => ({
  key,
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.display,
  label: label(key, text),
});

/**
 * Money received for a merchant document, recorded by hand
 * (`POST /api/site/accounting/billing-documents/{id}/settlements` with `{ at, amount, method, reference,
 * idempotencyKey }`). The dialog opens on the document's `settlement` record, which starts it at today, what
 * is open and a bank transfer, and carries an idempotency key made for that opening: a submit repeated after
 * a lost answer is the same payment, a second dialog a second one.
 *
 * `amount` is the `money` field, whose value is the contract's money `{ currency, minor }` as Core takes it.
 * Its currency is the document's: the record's `currency`, a hidden field the amount reads it from
 * (`currencyField`), so nobody picks another; Core refuses any other currency as well. Core takes the hidden
 * field beside the others and reads only what it names.
 */
const SETTLEMENT_RECORD_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_BILLING_FORM_IDS.settlementRecord,
  labelSetKey: DOCUMENT_LABEL_SET_KEY,
  fields: [
    hidden("id"),
    hidden("currency"),
    show("document", "Document"),
    show("total", "Total"),
    show("open", "Open"),
    {
      key: "at",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.date,
      label: label("at", "Received on"),
      description: label("at_hint", "The day the money arrived, never a day to come."),
      validation: required("at_required", "Choose the day the money arrived."),
    },
    {
      key: "amount",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.money,
      label: label("amount", "Amount"),
      description: label("amount_hint", "In the document's currency. It starts at what is open, and is never more."),
      // More than nothing, in whole minor units; at most what is open is Core's to hold.
      config: { currencyField: "currency", min: 1 },
      validation: required("amount_required", "Enter the amount received."),
    },
    {
      key: "method",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("method", "Method"),
      initialValue: "transfer",
      options: [
        { value: "transfer", label: label("method_transfer", "Bank transfer") },
        { value: "cash", label: label("method_cash", "Cash") },
        { value: "offset", label: label("method_offset", "Offset") },
        { value: "other", label: label("method_other", "Other") },
      ],
      validation: required("method_required", "Choose how the money came."),
    },
    {
      key: "reference",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("reference", "Reference"),
      description: label("reference_hint", "The bank's or payer's reference, where there is one."),
      validation: [{
        providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.maxLength,
        message: label("reference_length", "At most 255 characters."),
        config: { max: 255 },
      }],
    },
    hidden("idempotencyKey"),
  ],
};

/**
 * What is open of a merchant document given up (`POST .../billing-documents/{id}/write-off` with `{ reason,
 * idempotencyKey }`), now and by the acting person. Core reverses no tax here: the issuer does, where its
 * settings say so.
 */
const WRITE_OFF_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_BILLING_FORM_IDS.writeOff,
  labelSetKey: DOCUMENT_LABEL_SET_KEY,
  fields: [
    hidden("id"),
    show("document", "Document"),
    show("open", "Open"),
    {
      key: "reason",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.textarea,
      label: label("reason", "Reason"),
      description: label(
        "reason_hint",
        "Kept with the document. What is open is given up; no tax is reversed here -- the issuer reverses it where its settings say so.",
      ),
      validation: [
        ...required("reason_required", "Say why it is written off."),
        {
          providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.maxLength,
          message: label("reason_length", "At most 500 characters."),
          config: { max: 500 },
        },
      ],
    },
    hidden("idempotencyKey"),
  ],
};

const loadLabels = createPhiFormLabelSetLoader(
  () => import("./labels").then((module) => module.getPhiBillingSeriesFormLabels),
);

const loadDocumentLabels = createPhiFormLabelSetLoader(
  () => import("./labels").then((module) => module.getPhiBillingDocumentFormLabels),
);

const form = (
  formId: (typeof PHI_BILLING_FORM_IDS)[keyof typeof PHI_BILLING_FORM_IDS],
  descriptor: PhiFormDescriptor,
  submitHandlerKey: (typeof PHI_BILLING_FORM_HANDLER_KEYS)[keyof typeof PHI_BILLING_FORM_HANDLER_KEYS],
  title: string,
  description: string,
  tags: readonly string[] = ["billing", "number-series"],
  labels = loadLabels,
) => definePhiRuntimeModuleForm({
  ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
  areas: ["accounting"],
  formId,
  version: 1,
  flags: 0,
  title,
  description,
  category: "forms",
  tags: [...tags],
  descriptor,
  submitHandlerKey,
  loadLabels: labels,
});

export const PHI_BILLING_RUNTIME_MODULE_FORMS = [
  form(PHI_BILLING_FORM_IDS.seriesCreate, SERIES_CREATE_DESCRIPTOR, PHI_BILLING_FORM_HANDLER_KEYS.seriesCreate,
    "Add a number series", "A new number series: key, label, kinds, template, reset and the Add-ons that may number from it."),
  form(PHI_BILLING_FORM_IDS.seriesEdit, SERIES_EDIT_DESCRIPTOR, PHI_BILLING_FORM_HANDLER_KEYS.seriesEdit,
    "Change a number series", "A number series' label, kinds and allowed Add-ons; its key, template and reset stay."),
  form(PHI_BILLING_FORM_IDS.seriesReplace, SERIES_REPLACE_DESCRIPTOR, PHI_BILLING_FORM_HANDLER_KEYS.seriesReplace,
    "Replace a number series", "A new series under the same key with a template of its own; the one it replaces is closed."),
  form(PHI_BILLING_FORM_IDS.seriesCustomerCreate, SERIES_CUSTOMER_CREATE_DESCRIPTOR, PHI_BILLING_FORM_HANDLER_KEYS.seriesCreate,
    "Add the customer numbers", "The site's customer number series: label, template and reset; every member is numbered from it once."),
  form(PHI_BILLING_FORM_IDS.settlementRecord, SETTLEMENT_RECORD_DESCRIPTOR, PHI_BILLING_FORM_HANDLER_KEYS.settlementRecord,
    "Record a payment", "Money received for a merchant's billing document by hand: the day, the amount, the method and the reference.",
    ["billing", "settlement"], loadDocumentLabels),
  form(PHI_BILLING_FORM_IDS.writeOff, WRITE_OFF_DESCRIPTOR, PHI_BILLING_FORM_HANDLER_KEYS.writeOff,
    "Write off a billing document", "What is open of a merchant's billing document given up, with the reason kept.",
    ["billing", "write-off"], loadDocumentLabels),
] as const;
