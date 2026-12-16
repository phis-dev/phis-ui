import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import type { PhiRuntimeModuleDefinition } from "../../../types/cms-plugins";
import type { PhiRuntimeModuleId } from "../contracts";
import { createPhiSharedRuntimeDataProviderKey } from "../../../constants/runtime-data-provider-key";
import { createPhiSharedFormProviderKey } from "../../../components/forms/form-provider-contract";
import { createPhiFormId } from "../../../types/form-id";

export const PHI_BILLING_RUNTIME_MODULE_ID =
  `${PHI_SHARED_PACKAGE_NAME}/modules/billing` as const satisfies PhiRuntimeModuleId;

/**
 * The Module's identity as its Label Sets inherit it (`definePhiRuntimeModuleLabelSet`), stated beside
 * the id so a Label Set a tree reads does not import the definition that imports the tree.
 */
export const PHI_BILLING_RUNTIME_MODULE_IDENTITY = {
  moduleId: PHI_BILLING_RUNTIME_MODULE_ID,
} as const satisfies Pick<PhiRuntimeModuleDefinition, "moduleId" | "sourceLocale">;

export const PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS = {
  /** Billing documents: the person's own (App) and every one of the Site (Accounting). */
  documents: createPhiSharedRuntimeDataProviderKey("tables", "billing-documents"),
  /** The Site's number series. */
  series: createPhiSharedRuntimeDataProviderKey("tables", "billing-series"),
  /** The Site's billing settings: the delivery default and Core's dunning, as Tables edited cell by cell. */
  settings: createPhiSharedRuntimeDataProviderKey("tables", "billing-settings"),
  /** The installed Add-ons a series may let number from it (their manifest declares `billing.issues`). */
  issuers: createPhiSharedRuntimeDataProviderKey("options", "billing-issuers"),
  /** The number a template would give the next document now, as Core answers it. */
  nextNumber: createPhiSharedRuntimeDataProviderKey("options", "billing-next-number"),
} as const;

/** The resources of the documents Provider: the signed-in person's own, and every one of the Site. */
export const PHI_BILLING_DOCUMENT_RESOURCE_KEYS = {
  own: "own",
  site: "site",
  /** Accounting's "to print": available documents on paper that have not gone out yet. */
  toPrint: "to-print",
  /** Accounting's dunning list: the Site's merchant invoices open past their due date, one row each. */
  dunning: "dunning",
} as const;

/**
 * The resources of the billing settings Provider (phis-server `GET/PUT /api/site/accounting/billing-settings`):
 * one settings value, read and written whole, shown as four Tables -- the Site's row, the three levels, the
 * fees by currency and the countries' suggestions.
 */
export const PHI_BILLING_SETTINGS_RESOURCE_KEYS = {
  site: "site",
  levels: "levels",
  fees: "fees",
  suggestions: "suggestions",
} as const;

export const PHI_BILLING_SERIES_RESOURCE_KEY = "series";

/**
 * The resource Accounting's payment and write-off Forms open on: one merchant document as those Forms
 * hold it -- its line, what is open, the day and amount a payment starts from, and a fresh idempotency
 * key for each time a dialog opens (`services/documents-table.tsx`). Read by record only; no Table lists it.
 */
export const PHI_BILLING_SETTLEMENT_RESOURCE_KEY = "settlement";

/** The binding params a document Table hands its Provider: words the Provider writes into a row. */
export const PHI_BILLING_DOCUMENT_PARAM_KEYS = {
  /** "For invoice %1", the line under a credit note's or a reminder's description. */
  forInvoiceText: "forInvoiceText",
  /** "%1 open", the line under a payment state that leaves an amount open. */
  openText: "openText",
  /** The words of a settlement's method, by method, for the record's payment history. */
  methodTexts: "methodTexts",
  /** "Level %1, due %2", a reminder's line in the record of its invoice. */
  reminderText: "reminderText",
  /** "Recorded by %1", the end of a settlement's or write-off's line; %1 the recording member's name. */
  recordedByText: "recordedByText",
  /** "Tax %1 on %2: %3", a line of a document's taxes: rate and jurisdiction, base, tax. */
  taxText: "taxText",
  /** "Waiting to be rendered: %1 attempts so far, the next at %2", while Core renders a document's file. */
  renderingText: "renderingText",
  /** "Sent %1", under a document's delivery once it went out; %1 the day and time. */
  deliverySentText: "deliverySentText",
  /** "Not sent yet", under a document's delivery while it waits. */
  deliveryPendingText: "deliveryPendingText",
  /** The words of a dunning level by level ("1": "Payment reminder"), for the dunning list's lines. */
  levelTexts: "levelTexts",
  /** "On %1", what the dunning list says beside a next step that waits for a day. */
  nextAtText: "nextAtText",
} as const;

/** The binding params the settings Tables hand their Provider: words it writes into rows and answers. */
export const PHI_BILLING_SETTINGS_PARAM_KEYS = {
  /** The choice of no number series ("None: Core does not remind yet"). */
  noSeriesText: "noSeriesText",
  /** Said where somebody saved the settings in between (409); the Tables then read them again. */
  conflictText: "conflictText",
  /** "Applied the suggestion for %1. Reload the Tables above to see it.", %1 the country. */
  appliedText: "appliedText",
  /** Said for a fee that is no amount in the currency's minor units. */
  feeInvalidText: "feeInvalidText",
  /** Said for a default interest that is no rate in per cent. */
  rateInvalidText: "rateInvalidText",
  /** What a suggestion says in place of a rate where the law ties it to a base rate. */
  baseRateText: "baseRateText",
  /** The legal basis of a country's suggestion in the reader's language, by country; Core's English otherwise. */
  noteTexts: "noteTexts",
} as const;

/** The Pages the Module brings, by the keys their nodes' preset ids are derived from. */
export const PHI_BILLING_PAGE_PRESET_KEYS = {
  appDocuments: "app-billing-documents-page",
  accountingDocuments: "accounting-billing-documents-page",
  accountingSeries: "accounting-billing-series-page",
  accountingSettings: "accounting-billing-settings-page",
  accountingDunning: "accounting-billing-dunning-page",
  accountingToPrint: "accounting-billing-to-print-page",
} as const;

export const PHI_BILLING_FORM_IDS = {
  seriesCreate: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "billing/series-create"),
  seriesEdit: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "billing/series-edit"),
  seriesReplace: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "billing/series-replace"),
  seriesCustomerCreate: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "billing/series-customer-create"),
  settlementRecord: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "billing/settlement-record"),
  writeOff: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "billing/write-off"),
} as const;

/** The Module's own field type: the next number of a template, a preview Core answers (`forms.ts`). */
export const PHI_BILLING_NEXT_NUMBER_FIELD_PROVIDER_KEY = createPhiSharedFormProviderKey("field", "billing-next-number");
