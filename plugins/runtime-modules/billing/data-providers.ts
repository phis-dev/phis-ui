import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import type { PhiTableProviderFieldDefinition } from "../../../types/table-widget";
import {
  PHI_BILLING_DOCUMENT_RESOURCE_KEYS,
  PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_BILLING_RUNTIME_MODULE_ID,
  PHI_BILLING_SERIES_RESOURCE_KEY,
  PHI_BILLING_SETTINGS_RESOURCE_KEYS,
  PHI_BILLING_SETTLEMENT_RESOURCE_KEY,
} from "./ids";

const KIND_OPTIONS = [
  { value: "invoice", label: "Invoice" },
  { value: "credit-note", label: "Credit note" },
  { value: "reminder", label: "Reminder" },
  { value: "receipt", label: "Receipt" },
  { value: "confirmation", label: "Confirmation" },
];

const STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "available", label: "Available" },
  { value: "voided", label: "Voided" },
  { value: "failed", label: "Failed" },
];

const PAYMENT_STATE_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "partially-paid", label: "Partially paid" },
  { value: "paid", label: "Paid" },
  { value: "written-off", label: "Written off" },
];

/** The payment state as a reader is told it: Core's, and `overdue` for one still open past its due date. */
const PAYMENT_STATUS_OPTIONS = [
  ...PAYMENT_STATE_OPTIONS.slice(0, 2),
  { value: "overdue", label: "Overdue" },
  ...PAYMENT_STATE_OPTIONS.slice(2),
];

const DELIVERY_OPTIONS = [
  { value: "email", label: "E-mail" },
  { value: "paper", label: "Paper" },
];

const SETTLEMENT_METHOD_OPTIONS = [
  { value: "transfer", label: "Bank transfer" },
  { value: "cash", label: "Cash" },
  { value: "offset", label: "Offset" },
  { value: "other", label: "Other" },
];

/** A document's list fields as a row speaks them (`services/documents-table.tsx`), for both resources. */
const DOCUMENT_FIELDS: PhiTableProviderFieldDefinition[] = [
  { key: "id", title: "ID", type: "string", required: true },
  { key: "kind", title: "Kind", type: "enum", options: KIND_OPTIONS },
  { key: "number", title: "Number", type: "string" },
  { key: "label", title: "Label", type: "string" },
  { key: "issuerName", title: "Issuer", type: "string" },
  { key: "issuerKind", title: "Issued by", type: "enum", options: [{ value: "merchant", label: "Merchant" }, { value: "provider", label: "Provider" }] },
  { key: "sourceAddonId", title: "Source", type: "string" },
  { key: "consumerAddonId", title: "Sale of", type: "string" },
  { key: "reference", title: "Reference", type: "string" },
  { key: "issuedAt", title: "Issued", type: "datetime" },
  // `PhisPaymentMoney`; the converted amount where the Provider converted.
  { key: "total", title: "Total", type: "json" },
  { key: "presentment", title: "Paid as", type: "json" },
  { key: "status", title: "State", type: "enum", options: STATUS_OPTIONS },
  { key: "paymentState", title: "Payment", type: "enum", options: PAYMENT_STATE_OPTIONS },
  // Core's state, or `overdue` where it is still open past `dueAt`.
  { key: "paymentStatus", title: "Payment state", type: "enum", options: PAYMENT_STATUS_OPTIONS },
  // `content.payment.dueAt` as the list answers it, for an invoice or a reminder: the day in the Site's zone.
  { key: "dueAt", title: "Due", type: "date" },
  // `PhisPaymentMoney`: what is still open (total, less credit notes and settlements), while it is open.
  { key: "openAmount", title: "Open", type: "json" },
  // The same in the Page's words ("CHF 12.50 open"), from the binding's `openText`.
  { key: "openLabel", title: "Open (line)", type: "string" },
  // `PhisPaymentMoney`: what the invoice's credit notes take off, where they take anything.
  { key: "credited", title: "Credited", type: "json" },
  // Where the person pays it online (the person's own list only; Core answers it for an open document).
  { key: "payPath", title: "Pay online", type: "string" },
  // A merchant's document with something open, which Accounting records a payment for or writes off.
  { key: "settleable", title: "Open for a payment", type: "boolean" },
  // `PhisBillingDocumentFlag` as one tag each: `voided`, `credited`, `detached`.
  { key: "marks", title: "Marks", type: "json" },
  // The number of the invoice a credit note or reminder refers to, where the listing has read it.
  { key: "correctsNumber", title: "For invoice", type: "string" },
  // The same in the Page's words ("For invoice PHI-2600042"), from the binding's `forInvoiceText`.
  { key: "correctsLabel", title: "For invoice (line)", type: "string" },
  { key: "retainUntil", title: "Kept until", type: "datetime" },
  // Open and Download need a document that is there to open.
  { key: "available", title: "Available", type: "boolean" },
  // How it reaches its buyer (`PhisBillingDocument.delivery`): `email` or `paper`, null where the issuer does.
  { key: "delivery", title: "Delivery", type: "enum", options: DELIVERY_OPTIONS },
  // When it went out (sent by Core or marked sent); null while it waits.
  { key: "deliveredAt", title: "Sent", type: "datetime" },
  // The same in the Page's words ("Sent 12 Dec 2026, 09:14", "Not sent yet"), from the binding's texts.
  { key: "deliveryLine", title: "Delivery (line)", type: "string" },
  // Still to go out on paper: on "to print", marked sent there.
  { key: "printPending", title: "Waiting to be printed", type: "boolean" },
  // Still to go out, so its way can change: by e-mail instead of on paper, or the other way.
  { key: "toEmail", title: "Can go out by e-mail instead", type: "boolean" },
  { key: "toPaper", title: "Can go out on paper instead", type: "boolean" },
];

/** What only the staff record reads (`GET /api/site/accounting/billing-documents/:id`). */
const DOCUMENT_DETAIL_FIELDS: PhiTableProviderFieldDefinition[] = [
  { key: "fileLabel", title: "File", type: "string" },
  { key: "seriesLabel", title: "Number series", type: "string" },
  { key: "voidReason", title: "Why voided", type: "string" },
  { key: "correctionNumbers", title: "Corrected by", type: "json" },
  { key: "paymentId", title: "Payment", type: "string" },
  { key: "subscriptionId", title: "Subscription", type: "string" },
  { key: "seller", title: "Seller", type: "string" },
  { key: "buyer", title: "Buyer", type: "string" },
  { key: "lines", title: "Lines", type: "string" },
  { key: "notes", title: "Notes", type: "string" },
  // The money received, one line each: day, amount, method, reference, who recorded it.
  { key: "settlementLines", title: "Payments received", type: "string" },
  // The write-off: day, reason, who recorded it.
  { key: "writtenOffLine", title: "Written off", type: "string" },
  // The reminders of an invoice, one line each: number, level and new due date.
  { key: "reminderLines", title: "Reminders", type: "string" },
  // While Core renders the file (`rendering.state` `pending`): its attempts and the next one, and the last error.
  { key: "renderingLine", title: "Rendering", type: "string" },
  { key: "renderingError", title: "Rendering error", type: "string" },
  // A Provider's document whose fetching was given up: Retry starts it again.
  { key: "retryable", title: "Can be fetched again", type: "boolean" },
];

/**
 * What the person's own detail reads (`GET /api/site/account/billing-documents/:id`): how to pay an invoice --
 * IBAN, BIC, the reference as printed, the payment code's payload as text -- and its lines and totals.
 */
const OWN_DETAIL_FIELDS: PhiTableProviderFieldDefinition[] = [
  { key: "iban", title: "IBAN", type: "string" },
  { key: "bic", title: "BIC", type: "string" },
  { key: "paymentReference", title: "Payment reference", type: "string" },
  { key: "paymentCode", title: "Payment code", type: "string" },
  { key: "lines", title: "Lines", type: "string" },
  // `PhisPaymentMoney`: the total before tax.
  { key: "net", title: "Net", type: "json" },
  { key: "taxLines", title: "Taxes", type: "string" },
];

/*
 * Accounting's acts on a document's delivery (`POST .../billing-documents/{id}/delivery`): marked sent once
 * printed and posted, and the way of one still to go out changed. Core refuses what does not apply (409).
 */
const DELIVERY_ACTIONS = [
  {
    key: "markSent",
    title: "Mark as sent",
    scope: "row" as const,
    intent: "write" as const,
    confirmation: "required" as const,
    visibleWhen: { source: "row" as const, valuePath: "printPending", operator: "truthy" as const },
  },
  {
    key: "deliverByEmail",
    title: "Send by e-mail instead",
    scope: "row" as const,
    intent: "write" as const,
    confirmation: "required" as const,
    visibleWhen: { source: "row" as const, valuePath: "toEmail", operator: "truthy" as const },
  },
  {
    key: "deliverOnPaper",
    title: "Send on paper instead",
    scope: "row" as const,
    intent: "write" as const,
    confirmation: "required" as const,
    visibleWhen: { source: "row" as const, valuePath: "toPaper", operator: "truthy" as const },
  },
];

/** What the dunning list reads of an invoice besides its list fields (`GET /api/site/accounting/dunning`). */
const DUNNING_FIELDS: PhiTableProviderFieldDefinition[] = [
  // The highest reminder level so far, of every issuer: "1", "2", "3"; null for none.
  { key: "level", title: "Level", type: "enum", options: [{ value: "1", label: "Payment reminder" }, { value: "2", label: "First reminder" }, { value: "3", label: "Final reminder" }] },
  // The invoice's reminders, oldest first, by number.
  { key: "reminderNumbers", title: "Reminders", type: "json" },
  // What Core does next while it still reminds; null once the dunning ended.
  { key: "next", title: "Next step", type: "enum", options: [
    { value: "not-due", label: "Waiting for the due date" },
    { value: "not-sent", label: "Waiting for the last reminder to go out" },
    { value: "pending", label: "Waiting for the last reminder's file" },
    { value: "remind", label: "Reminds next" },
    { value: "end", label: "Ends the dunning" },
  ] },
  // The next step's day or level in the Page's words.
  { key: "nextLine", title: "Next step (line)", type: "string" },
];

const OPEN_ACTIONS = [
  {
    key: "open",
    title: "Open",
    scope: "row" as const,
    intent: "read" as const,
    disabledWhen: { source: "row" as const, valuePath: "available", operator: "falsy" as const },
  },
  {
    key: "download",
    title: "Download",
    scope: "row" as const,
    intent: "read" as const,
    disabledWhen: { source: "row" as const, valuePath: "available", operator: "falsy" as const },
  },
];

/**
 * Billing documents and number series over Core's routes (phis-server docs/API.md, `billing:v1`).
 *
 * `own` is the signed-in person's own documents (`GET /api/site/account/billing-documents`), every issuer,
 * newest first, a page at a time by cursor, with the detail of one of them (`.../{id}`: how to pay it, its
 * lines and totals); `site` every document of the Site for Admin and Accountant
 * (`GET /api/site/accounting/billing-documents`), with the read-only record a detail dialog shows and
 * Retry for a Provider's document whose fetching was given up. Open and Download ask Core for a signed
 * address of the one document and go there; nothing of the file passes through the Page.
 *
 * `series` is the Site's number series (`/api/site/accounting/billing-series`), each with the number the
 * next document would get; its Forms add, change and replace one (`forms.ts`), and Close is its act.
 * `issuers` are the Add-ons a series may let number from it, `nextNumber` the preview Core answers for a
 * template and reset.
 */
export const PHI_BILLING_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.documents,
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Billing documents",
    description: "Invoices, receipts and the other billing documents of every issuer.",
    resources: [
      {
        resourceKey: PHI_BILLING_DOCUMENT_RESOURCE_KEYS.own,
        title: "My billing documents",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [...DOCUMENT_FIELDS, ...OWN_DETAIL_FIELDS],
        query: {
          search: false,
          filterFields: ["kinds", "year"],
          sorting: "none",
          pagination: "cursor",
        },
        actions: OPEN_ACTIONS,
      },
      {
        resourceKey: PHI_BILLING_DOCUMENT_RESOURCE_KEYS.site,
        title: "Billing documents of the Site",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [...DOCUMENT_FIELDS, ...DOCUMENT_DETAIL_FIELDS],
        query: {
          search: true,
          filterFields: ["userId", "issuerKind", "issuer", "kinds", "source", "status", "paymentState", "from", "to"],
          sorting: "none",
          pagination: "cursor",
        },
        actions: [
          ...OPEN_ACTIONS,
          {
            key: "retry",
            title: "Retry",
            scope: "row",
            intent: "write",
            confirmation: "required",
            visibleWhen: { source: "row", valuePath: "retryable", operator: "truthy" },
          },
          ...DELIVERY_ACTIONS,
        ],
      },
      {
        resourceKey: PHI_BILLING_DOCUMENT_RESOURCE_KEYS.toPrint,
        title: "Billing documents to print",
        rowIdentityPath: "id",
        recordRead: false,
        fields: DOCUMENT_FIELDS,
        query: {
          search: false,
          filterFields: [],
          sorting: "none",
          pagination: "cursor",
        },
        actions: [...OPEN_ACTIONS, ...DELIVERY_ACTIONS],
      },
      {
        resourceKey: PHI_BILLING_DOCUMENT_RESOURCE_KEYS.dunning,
        title: "Invoices in dunning",
        // The invoice's id: the payment and write-off Forms read the invoice by it.
        rowIdentityPath: "id",
        recordRead: false,
        fields: [...DOCUMENT_FIELDS, ...DUNNING_FIELDS],
        query: {
          search: false,
          filterFields: ["ended"],
          sorting: "none",
          pagination: "cursor",
        },
        actions: OPEN_ACTIONS,
      },
      {
        resourceKey: PHI_BILLING_SETTLEMENT_RESOURCE_KEY,
        title: "A document's payment or write-off",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "document", title: "Document", type: "string" },
          { key: "total", title: "Total", type: "string" },
          { key: "open", title: "Open", type: "string" },
          // The day a payment starts from: today in the Site's time zone.
          { key: "at", title: "Received on", type: "date" },
          // The document's currency, which the amount is in.
          { key: "currency", title: "Currency", type: "string" },
          // `PhisPaymentMoney`: what is open, as the `money` field holds it and Core takes `amount`.
          { key: "amount", title: "Amount", type: "json" },
          { key: "method", title: "Method", type: "enum", options: SETTLEMENT_METHOD_OPTIONS },
          { key: "reference", title: "Reference", type: "string" },
          // New for every read, so one dialog's repeated submits are one payment and two dialogs are two.
          { key: "idempotencyKey", title: "Idempotency key", type: "string" },
        ],
        query: {
          search: false,
          filterFields: [],
          sorting: "none",
          pagination: "none",
        },
        actions: [],
      },
    ],
  },
  {
    key: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.series,
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Number series",
    description: "The number series the Site's issued documents are numbered from.",
    resources: [
      {
        resourceKey: PHI_BILLING_SERIES_RESOURCE_KEY,
        title: "Number series",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "key", title: "Key", type: "string" },
          { key: "label", title: "Label", type: "string" },
          { key: "template", title: "Template", type: "string" },
          { key: "reset", title: "Reset", type: "enum", options: [{ value: "none", label: "Never" }, { value: "yearly", label: "Every year" }] },
          { key: "next", title: "Next number", type: "string" },
          { key: "kinds", title: "Kinds", type: "json" },
          // What the Table shows it numbering: its kinds, or `customer` for the customer number series.
          { key: "numbers", title: "Numbers", type: "json" },
          { key: "sources", title: "Allowed Add-ons", type: "json" },
          { key: "state", title: "State", type: "enum", options: [{ value: "open", label: "Open" }, { value: "used", label: "In use" }, { value: "closed", label: "Closed" }] },
          // `PhisBillingNumberSeriesFlag` as the yes/no a condition reads.
          { key: "used", title: "Has numbered a document or a person", type: "boolean" },
          { key: "closed", title: "Closed", type: "boolean" },
          { key: "createdAt", title: "Created", type: "datetime" },
          { key: "closedAt", title: "Closed at", type: "datetime" },
        ],
        query: {
          search: false,
          filterFields: [],
          sorting: "none",
          pagination: "none",
        },
        actions: [
          {
            key: "close",
            title: "Close",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
            disabledWhen: { source: "row", valuePath: "closed", operator: "truthy" },
          },
        ],
      },
    ],
  },
  {
    key: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.settings,
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Billing settings",
    description: "How billing documents reach their buyer by default, and Core's dunning: levels, fees, interest.",
    resources: [
      {
        resourceKey: PHI_BILLING_SETTINGS_RESOURCE_KEYS.site,
        title: "Delivery and dunning of the Site",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          // The Site's default way, which the buyer's wish and the issuer's choice beat.
          { key: "delivery", title: "Delivery", type: "enum", options: DELIVERY_OPTIONS, required: true, mutable: true },
          // The Site's payment term for invoices in days (0 to 90).
          { key: "dueDays", title: "Payment term (days)", type: "number", mutable: true, required: true, constraints: { min: 0, max: 90, step: 1, precision: 0 } },
          // The key of the open series that numbers reminders; "" for none (Core does not remind yet).
          { key: "series", title: "Number series", type: "string", mutable: true, rowOptionsPath: "seriesOptions" },
          // The open series that number reminders, and none, as `[{ value, label }]`.
          { key: "seriesOptions", title: "Number series to choose from", type: "json" },
          // Per cent a year as a decimal ("5", "9.12"); "" for no interest.
          { key: "interestRate", title: "Default interest", type: "string", mutable: true },
          // `dunning.flags & FeeTaxable`: a reminder fee carries VAT.
          { key: "feeTaxable", title: "Fees with VAT", type: "boolean", mutable: true },
          // What keeps Core's dunning from running (`missing`), or `ready`.
          { key: "state", title: "Dunning", type: "enum[]", options: [
            { value: "ready", label: "Running" },
            { value: "series", label: "No number series for reminders" },
            { value: "renderer", label: "No renderer for documents" },
          ] },
          { key: "updatedAt", title: "Saved", type: "datetime" },
        ],
        query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
        actions: [],
      },
      {
        resourceKey: PHI_BILLING_SETTINGS_RESOURCE_KEYS.levels,
        title: "Dunning levels",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "level", title: "Level", type: "enum", options: [{ value: "1", label: "Payment reminder" }, { value: "2", label: "First reminder" }, { value: "3", label: "Final reminder" }] },
          // Only the payment reminder can be switched off.
          { key: "switchable", title: "Can be switched off", type: "boolean" },
          {
            key: "active",
            title: "On",
            type: "boolean",
            mutable: true,
            mutableWhen: { source: "row", valuePath: "switchable", operator: "truthy" },
          },
          { key: "graceDays", title: "Grace period", type: "number", mutable: true, required: true, constraints: { min: 1, max: 365, step: 1, precision: 0 } },
          // The level's way; `invoice` for none of its own (the invoice's, else the Site's).
          { key: "delivery", title: "Delivery", type: "enum", mutable: true, required: true, options: [{ value: "invoice", label: "As the invoice" }, ...DELIVERY_OPTIONS] },
          { key: "interest", title: "Charges interest", type: "boolean", mutable: true },
          // The level's fees as one line ("CHF 20.00 · EUR 5.00"), edited by currency in the fees Table.
          { key: "fees", title: "Fees", type: "string" },
        ],
        query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
        actions: [],
      },
      {
        resourceKey: PHI_BILLING_SETTINGS_RESOURCE_KEYS.fees,
        title: "Dunning fees by currency",
        rowIdentityPath: "currency",
        fields: [
          { key: "currency", title: "Currency", type: "string", required: true },
          // The fee in the currency's major unit as typed ("20", "20.00"); "" for none.
          { key: "level1", title: "Payment reminder", type: "string", mutable: true },
          { key: "level2", title: "First reminder", type: "string", mutable: true },
          { key: "level3", title: "Final reminder", type: "string", mutable: true },
          // A fee is set in this currency at any level.
          { key: "used", title: "In use", type: "boolean" },
        ],
        query: { search: true, filterFields: [], sorting: "none", pagination: "offset", total: true },
        actions: [],
      },
      {
        resourceKey: PHI_BILLING_SETTINGS_RESOURCE_KEYS.suggestions,
        title: "Suggestions by country",
        rowIdentityPath: "country",
        fields: [
          { key: "country", title: "Country", type: "string", required: true },
          { key: "currency", title: "Currency", type: "string" },
          // The three fees in the currency, as one line.
          { key: "fees", title: "Fees", type: "string" },
          // Per cent a year, or the Page's words where the law ties it to a base rate.
          { key: "interestRate", title: "Default interest", type: "string" },
          { key: "feeTaxable", title: "Fees with VAT", type: "boolean" },
          // The legal basis, in the Page's words where it has them, else Core's English.
          { key: "note", title: "Legal basis", type: "string" },
        ],
        query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
        actions: [{
          key: "apply",
          title: "Apply",
          scope: "row",
          intent: "write",
          confirmation: "required",
        }],
      },
    ],
  },
  {
    key: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.issuers,
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Issuing Add-ons",
    description: "The installed Add-ons that issue billing documents, for a number series' allowed Add-ons.",
  },
  {
    key: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.nextNumber,
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Next number",
    description: "The number a template would give the next document now, as Core answers it.",
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
