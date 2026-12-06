import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import type { PhiTableProviderFieldDefinition } from "../../../types/table-widget";
import {
  PHI_TAXES_RESOURCE_KEYS as RESOURCES,
  PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_TAXES_RUNTIME_MODULE_ID,
} from "./ids";

const options = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

/** What a rate row, a report row and a recorded line can be (`PhisTaxability`); a row only the first four. */
const PHI_TAXES_RATE_TAXABILITIES = ["taxable", "zero-rated", "exempt", "outside-scope"] as const;
const PHI_TAXES_TAXABILITIES = [...PHI_TAXES_RATE_TAXABILITIES, "reverse-charge", "not-registered"] as const;
export const PHI_TAXES_REGISTRATION_KINDS = ["domestic", "oss-union", "oss-non-union", "ioss", "state", "other"] as const;
const PHI_TAXES_CHANGE_KINDS = ["open", "replace", "close"] as const;
const PHI_TAXES_CHANGE_STATES = ["proposed", "confirmed", "rejected", "superseded"] as const;
const PHI_TAXES_RECORDING_STATES = ["failed", "pending", "done"] as const;

const NO_QUERY = { search: false, filterFields: [], sorting: "none", pagination: "none" } as const;

const RATE_FIELDS: PhiTableProviderFieldDefinition[] = [
  { key: "id", title: "ID", type: "string", required: true },
  { key: "profile", title: "Profile", type: "string" },
  { key: "country", title: "Country", type: "string" },
  { key: "region", title: "Region", type: "string" },
  { key: "category", title: "Category", type: "string" },
  { key: "taxability", title: "Taxability", type: "enum", options: options(PHI_TAXES_RATE_TAXABILITIES) },
  { key: "rate", title: "Rate", type: "string" },
  { key: "jurisdiction", title: "Jurisdiction", type: "string" },
  { key: "label", title: "Label", type: "string" },
  { key: "validFrom", title: "Valid from", type: "date" },
  { key: "validTo", title: "Valid to", type: "date" },
  // `PhisTaxRateFlag` and `silentSince` as one tag each: `reverse-charge`, `sourced`, `silent`.
  { key: "marks", title: "Marks", type: "json" },
  { key: "checkedAt", title: "Last confirmed by a source", type: "datetime" },
  { key: "silentSince", title: "No source answers since", type: "date" },
  // `PhisTaxRateFlag` as a proposal takes it: `reverse-charge`, `sourced`.
  { key: "flags", title: "Flags", type: "json" },
  // The row in one line, the title of the dialogs that propose a change of it.
  { key: "summary", title: "Row", type: "string" },
  // The proposals' own field, carried by the row they open on.
  { key: "rateId", title: "Row ID", type: "string" },
];

/** A rate row as the proposal to change it opens on it: the values to change, and no day of its own. */
const RATE_CHANGE_FIELDS: PhiTableProviderFieldDefinition[] = [
  { key: "id", title: "ID", type: "string", required: true },
  { key: "profile", title: "Profile", type: "string" },
  { key: "rateId", title: "Row ID", type: "string" },
  { key: "summary", title: "Row", type: "string" },
  { key: "taxability", title: "Taxability", type: "enum", options: options(PHI_TAXES_RATE_TAXABILITIES) },
  { key: "rate", title: "Rate", type: "string" },
  { key: "jurisdiction", title: "Jurisdiction", type: "string" },
  { key: "label", title: "Label", type: "string" },
  { key: "flags", title: "Flags", type: "json" },
];

/**
 * The Taxes Module's Providers over Core's Accounting > Taxes routes (phis-server docs/API.md, TAXES.md
 * "Admin routes"), each read in the browser with the viewer's session -- Core answers Admin and Accountant
 * and nobody else, and the Settings routes the Admin alone.
 *
 * - `rates`: a rates profile's rows on a day or all of them, and its registrations; a row's record opens
 *   the close proposal, its `rate-change` record the proposal to change it, a registration's the Form that
 *   ends it.
 * - `changes`: the change log of a rates profile, a page at a time by cursor, filtered by state; Confirm
 *   is the row's act and answers how many sales were recorded at the old row since its date.
 * - `sources`: the rate sources in their order with what they declared and the schedule; Check now; the
 *   presets they offer, a preset's rows as its record; the order (Settings, dragged) and the schedule's
 *   record (Settings).
 * - `transactions`: the ledger, live or test, by period, profile and consuming Add-on; a transaction's
 *   record with its lines and reversals.
 * - `report`: the report of a period, and its CSV download.
 * - `recordings`: the tax Core records for payments under `stated`; Retry for a failed one.
 * - `profiles`: the Site's tax profiles as choices, every one or only the rates profiles.
 */
export const PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.rates,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Tax rates",
    description: "A rates profile's rows and the registrations its taxable rows need.",
    resources: [
      {
        resourceKey: RESOURCES.rates,
        title: "Rates",
        rowIdentityPath: "id",
        recordRead: true,
        fields: RATE_FIELDS,
        query: { search: false, filterFields: ["profile", "on", "all"], sorting: "none", pagination: "none" },
      },
      {
        resourceKey: RESOURCES.rateChange,
        title: "Rate row to change",
        rowIdentityPath: "id",
        recordRead: true,
        fields: RATE_CHANGE_FIELDS,
        query: NO_QUERY,
      },
      {
        resourceKey: RESOURCES.registrations,
        title: "Registrations",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "profile", title: "Profile", type: "string" },
          { key: "jurisdiction", title: "Jurisdiction", type: "string" },
          { key: "kind", title: "Kind", type: "enum", options: options(PHI_TAXES_REGISTRATION_KINDS) },
          { key: "taxId", title: "Tax ID", type: "string" },
          { key: "activeFrom", title: "Active from", type: "date" },
          { key: "expiresAt", title: "Ends", type: "date" },
          // Ending applies to one that has no end yet, or one further ahead.
          { key: "ended", title: "Ended", type: "boolean" },
        ],
        query: { search: false, filterFields: ["profile"], sorting: "none", pagination: "none" },
      },
    ],
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.changes,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Tax rate changes",
    description: "A rates profile's change log: what was proposed, by whom, and what was decided.",
    resources: [
      {
        resourceKey: RESOURCES.changes,
        title: "Changes",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "profile", title: "Profile", type: "string" },
          { key: "kind", title: "Change", type: "enum", options: options(PHI_TAXES_CHANGE_KINDS) },
          { key: "state", title: "State", type: "enum", options: options(PHI_TAXES_CHANGE_STATES) },
          { key: "rateId", title: "Row", type: "string" },
          // The proposed row, or the row closed, in one line.
          { key: "summary", title: "Proposal", type: "string" },
          { key: "effectiveOn", title: "From", type: "date" },
          { key: "proposedBy", title: "Proposed by", type: "enum", options: options(["operator", "user", "source"]) },
          // The person's id or the source's key.
          { key: "proposer", title: "Proposer", type: "string" },
          { key: "proposedAt", title: "Proposed", type: "datetime" },
          { key: "decidedBy", title: "Decided by", type: "enum", options: options(["operator", "user"]) },
          { key: "decider", title: "Decider", type: "string" },
          { key: "decidedAt", title: "Decided", type: "datetime" },
          { key: "reason", title: "Reason", type: "string" },
          // Confirm and reject apply to a proposal only.
          { key: "proposed", title: "Waits for a decision", type: "boolean" },
        ],
        query: { search: false, filterFields: ["profile", "state"], sorting: "none", pagination: "cursor" },
        actions: [
          {
            key: "confirm",
            title: "Confirm",
            scope: "row",
            intent: "write",
            confirmation: "required",
            visibleWhen: { source: "row", valuePath: "proposed", operator: "truthy" },
          },
        ],
      },
    ],
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.sources,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Tax rate sources",
    description: "The rate sources in the order they are asked, the presets they offer and the schedule.",
    resources: [
      {
        resourceKey: RESOURCES.sources,
        title: "Rate sources",
        rowIdentityPath: "key",
        fields: [
          { key: "key", title: "Key", type: "string", required: true },
          { key: "position", title: "Position", type: "number" },
          { key: "providerKey", title: "Source", type: "string" },
          { key: "providerAddonId", title: "Add-on", type: "string" },
          { key: "countries", title: "Countries", type: "json" },
          { key: "presets", title: "Presets", type: "json" },
          // `PhisTaxRateSourceFeatureFlag` as one tag each: `looks-ahead`, `billed`.
          { key: "marks", title: "Marks", type: "json" },
          { key: "accountIdentity", title: "Account", type: "string" },
          { key: "probedAt", title: "Probed", type: "datetime" },
        ],
        summaryFields: [{ key: "schedule", title: "Schedule", type: "string" }],
        query: NO_QUERY,
        actions: [
          { key: "sync", title: "Check now", scope: "resource", intent: "write", confirmation: "required" },
        ],
      },
      {
        resourceKey: RESOURCES.presets,
        title: "Presets",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "source", title: "Source", type: "string" },
          { key: "preset", title: "Preset", type: "string" },
          { key: "label", title: "Label", type: "string" },
          { key: "asOf", title: "Stated for", type: "date" },
          { key: "countries", title: "Countries", type: "json" },
          // The preset's rows, one per line, as the record asks the source for them.
          { key: "rows", title: "Rows", type: "string" },
          { key: "rowCount", title: "Rows", type: "number" },
        ],
        query: NO_QUERY,
      },
      {
        resourceKey: RESOURCES.order,
        title: "Order of the rate sources",
        rowIdentityPath: "key",
        fields: [
          { key: "key", title: "Key", type: "string", required: true },
          { key: "position", title: "Position", type: "number" },
          { key: "providerKey", title: "Source", type: "string" },
          { key: "providerAddonId", title: "Add-on", type: "string" },
          { key: "countries", title: "Countries", type: "json" },
        ],
        query: NO_QUERY,
        rowOrdering: "flat",
      },
      {
        /*
         * The record the schedule Form opens on, read in the browser with the viewer's session when the
         * Form mounts and again after it saved. No Table lists it: the Form writes it.
         */
        resourceKey: RESOURCES.schedule,
        title: "Schedule",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "everyDays", title: "Every days", type: "number", required: true },
        ],
        query: NO_QUERY,
      },
    ],
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.transactions,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Tax journal",
    description: "Every recorded sale and reversal of the Site's tax.",
    resources: [
      {
        resourceKey: RESOURCES.transactions,
        title: "Transactions",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "kind", title: "Kind", type: "enum", options: options(["sale", "reversal"]) },
          { key: "mode", title: "Mode", type: "enum", options: options(["live", "test"]) },
          { key: "profile", title: "Profile", type: "string" },
          { key: "providerKey", title: "Engine", type: "string" },
          { key: "reference", title: "Reference", type: "string" },
          { key: "postedAt", title: "Posted", type: "datetime" },
          // `PhisPaymentMoney`.
          { key: "base", title: "Base", type: "json" },
          { key: "tax", title: "Tax", type: "json" },
          { key: "total", title: "Total", type: "json" },
          { key: "country", title: "Customer country", type: "string" },
          { key: "jurisdictions", title: "Jurisdictions", type: "json" },
          // `PhisTaxCalculationFlag` as one tag each: `reverse-charge`, `not-registered`.
          { key: "marks", title: "Marks", type: "json" },
          { key: "paymentId", title: "Payment", type: "string" },
          { key: "refundId", title: "Refund", type: "string" },
          { key: "reversesId", title: "Reverses", type: "string" },
          { key: "createdAt", title: "Recorded", type: "datetime" },
          // What only the record reads (`GET .../transactions/:id`), written out.
          { key: "lines", title: "Lines", type: "string" },
          { key: "reversals", title: "Reversals", type: "string" },
          { key: "seller", title: "Seller", type: "string" },
          { key: "customer", title: "Customer", type: "string" },
          { key: "taxIdCheck", title: "Tax ID check", type: "string" },
          { key: "evidence", title: "Location evidence", type: "string" },
        ],
        query: { search: false, filterFields: ["mode", "from", "to", "profile", "addon"], sorting: "none", pagination: "cursor" },
      },
    ],
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.report,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Tax report",
    description: "Per profile, jurisdiction, rate and currency the sales, reversals and net of a period.",
    resources: [
      {
        resourceKey: RESOURCES.report,
        title: "Report",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "profile", title: "Profile", type: "string" },
          { key: "jurisdiction", title: "Jurisdiction", type: "string" },
          { key: "rate", title: "Rate", type: "string" },
          { key: "currency", title: "Currency", type: "string" },
          { key: "taxability", title: "Taxability", type: "enum", options: options(PHI_TAXES_TAXABILITIES) },
          // `PhisPaymentMoney` each, in the currency of the sale: no conversion.
          { key: "salesBase", title: "Sales base", type: "json" },
          { key: "salesTax", title: "Sales tax", type: "json" },
          { key: "reversalsBase", title: "Reversals base", type: "json" },
          { key: "reversalsTax", title: "Reversals tax", type: "json" },
          { key: "netBase", title: "Net base", type: "json" },
          { key: "netTax", title: "Net tax", type: "json" },
          { key: "lines", title: "Lines", type: "number" },
        ],
        query: { search: false, filterFields: ["from", "to", "profile"], sorting: "none", pagination: "none" },
        actions: [
          { key: "csv", title: "Download CSV", scope: "resource", intent: "read", confirmation: "none" },
        ],
      },
    ],
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.recordings,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Tax recordings",
    description: "The tax Core records for payments whose tax was stated, and the ones that failed.",
    resources: [
      {
        resourceKey: RESOURCES.recordings,
        title: "Recordings",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "paymentId", title: "Payment", type: "string" },
          { key: "refundId", title: "Refund", type: "string" },
          // The refund's id, empty for the capture.
          { key: "refund", title: "Refund or capture", type: "string" },
          { key: "consumerAddonId", title: "Sale of", type: "string" },
          { key: "reference", title: "Reference", type: "string" },
          { key: "state", title: "State", type: "enum", options: options(PHI_TAXES_RECORDING_STATES) },
          { key: "attempts", title: "Attempts", type: "number" },
          { key: "lastError", title: "Last error", type: "string" },
          { key: "factAt", title: "Happened", type: "datetime" },
          { key: "createdAt", title: "Created", type: "datetime" },
          { key: "nextAttemptAt", title: "Next attempt", type: "datetime" },
          { key: "failed", title: "Failed", type: "boolean" },
        ],
        query: { search: false, filterFields: ["state"], sorting: "none", pagination: "cursor" },
        actions: [
          {
            key: "retry",
            title: "Retry",
            scope: "row",
            intent: "write",
            confirmation: "required",
            visibleWhen: { source: "row", valuePath: "failed", operator: "truthy" },
          },
        ],
      },
    ],
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.profiles,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Tax profiles",
    description: "The Site's tax profiles, every one or only the rates profiles (params.scope).",
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
