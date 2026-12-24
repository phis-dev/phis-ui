"use client";

import { PhisTaxCalculationFlag, type PhisTaxTransaction } from "@phis/contracts/taxes";
import { formatPhisMoney } from "@phis/contracts/payments";
import { isPhiRecord } from "../../../../helpers/is-record";
import { readPhiTableParamText, readPhiTableStringFilter } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableProviderRecordRequest,
} from "../../../../types/table-widget";
import { PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import {
  PHI_TAXES_PARAM_KEYS,
  PHI_TAXES_RESOURCE_KEYS as RESOURCES,
  PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS,
} from "../ids";
import {
  buildPhiTaxesPageParams,
  PHI_TAXES_API_PATH,
  readPhiTaxesCursor,
  readPhiTaxesJson,
  readPhiTaxesToday,
  readPhiTaxesList,
  readPhiTaxesText,
  toPhiTaxesMoney,
} from "./shared";

/** What can answer a transaction: everything but a sale. */
type RelatedKind = Exclude<PhisTaxTransaction["kind"], "sale">;

const listOf = (value: unknown) => (Array.isArray(value) ? value.filter(isPhiRecord) : []);

/** An amount of the transaction's currency in the reader's language; nothing where it is none. */
function money(currency: string, minor: unknown, locale: string) {
  const amount = toPhiTaxesMoney(currency, minor);
  return amount ? formatPhisMoney(amount, locale) : "";
}

/** One transaction as the journal lists it: Core's fields, the jurisdictions of its lines, its bits as tags. */
export function toPhiTaxesTransactionRow(transaction: Record<string, unknown>): Record<string, unknown> {
  const flags = typeof transaction.flags === "number" ? transaction.flags : 0;
  const customer = isPhiRecord(transaction.customer) ? transaction.customer : {};
  const payment = isPhiRecord(transaction.payment) ? transaction.payment : null;
  const jurisdictions = [...new Set(listOf(transaction.lines)
    .flatMap((line) => (typeof line.jurisdiction === "string" ? [line.jurisdiction] : [])))];
  return {
    id: transaction.id,
    kind: transaction.kind,
    mode: transaction.mode,
    profile: transaction.profileKey,
    providerKey: transaction.providerKey,
    reference: transaction.reference,
    postedAt: transaction.postedAt,
    base: transaction.base,
    tax: transaction.tax,
    total: transaction.total,
    country: readPhiTaxesText(customer.country),
    jurisdictions,
    marks: [
      ...((flags & PhisTaxCalculationFlag.ReverseCharge) !== 0 ? ["reverse-charge"] : []),
      ...((flags & PhisTaxCalculationFlag.NotRegistered) !== 0 ? ["not-registered"] : []),
    ],
    paymentId: payment ? readPhiTaxesText(payment.paymentId) : null,
    refundId: payment ? readPhiTaxesText(payment.refundId) : null,
    reversesId: readPhiTaxesText(transaction.reversesId),
    createdAt: transaction.createdAt,
  };
}

/** The journal's request: mode (`live` unless the filter says `test`), period, profile and consuming Add-on. */
export function buildPhiTaxesTransactionParams(query: PhiTableProviderQueryRequest["query"]) {
  const params = buildPhiTaxesPageParams(query);
  for (const key of ["mode", "from", "to", "profile", "addon"] as const) {
    const value = readPhiTableStringFilter(query, key);
    if (value) params.set(key, value);
  }
  return params;
}

async function queryTransactions(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (request.resourceKey !== RESOURCES.transactions) {
    throw new PhiTableProviderError("resource-not-found", `Unknown tax journal resource "${request.resourceKey}".`);
  }
  const payload = await readPhiTaxesJson(
    `${PHI_TAXES_API_PATH}/transactions?${buildPhiTaxesTransactionParams(request.query)}`,
    "The tax journal",
    request.signal,
  );
  return {
    rows: readPhiTaxesList(payload, "transactions", "The tax journal").map(toPhiTaxesTransactionRow),
    nextCursor: readPhiTaxesCursor(payload),
  };
}

/**
 * One transaction for its record: the row, and written out what only the record shows -- its lines, what
 * answers it (a sale's reversals and their reinstatements, a reversal's reinstatement), seller and
 * customer, the tax id check and the location evidence. `kindWords` names each of those by its kind.
 */
export function toPhiTaxesTransactionRecord(
  transaction: Record<string, unknown>,
  reversals: readonly Record<string, unknown>[],
  locale: string,
  timeZone: string,
  kindWords: Readonly<Record<RelatedKind, string>>,
): Record<string, unknown> {
  const currency = typeof transaction.currency === "string" ? transaction.currency : "";
  const seller = isPhiRecord(transaction.seller) ? transaction.seller : {};
  const customer = isPhiRecord(transaction.customer) ? transaction.customer : {};
  const taxId = isPhiRecord(transaction.taxId) ? transaction.taxId : null;
  const evidence = isPhiRecord(transaction.evidence) ? transaction.evidence : {};
  const join = (parts: readonly unknown[]) => parts.filter((part) => typeof part === "string" && part).join(" · ") || null;
  return {
    ...toPhiTaxesTransactionRow(transaction),
    lines: listOf(transaction.lines).map((line) => join([
      line.reference,
      line.taxCategory,
      line.taxability === "taxable" && typeof line.rate === "string" ? `${line.rate} %` : line.taxability,
      line.jurisdiction,
      money(currency, line.amountMinor, locale),
      money(currency, line.taxMinor, locale),
    ])).join("\n") || null,
    reversals: reversals.map((reversal) => {
      const tax = isPhiRecord(reversal.tax) ? reversal.tax : {};
      if (reversal.kind !== "reversal" && reversal.kind !== "reinstatement") {
        throw new PhiTableProviderError("invalid-response", "A related transaction is not in the shape Core states.");
      }
      return join([
        typeof reversal.postedAt === "string" && !Number.isNaN(Date.parse(reversal.postedAt))
          ? readPhiTaxesToday(timeZone, new Date(reversal.postedAt))
          : null,
        kindWords[reversal.kind],
        reversal.reference,
        money(typeof tax.currency === "string" ? tax.currency : currency, tax.minor, locale),
      ]);
    }).join("\n") || null,
    seller: join([seller.country, seller.taxId]),
    customer: join([customer.name, customer.postalCode, customer.city, customer.region, customer.country]),
    taxIdCheck: taxId ? join([taxId.type, taxId.value, taxId.result, taxId.level]) : null,
    evidence: join([evidence.ipCountry, evidence.instrumentCountry]),
  };
}

async function readTransactionRecord({ resourceKey, rowIdentity, params, locale, timeZone, signal }: PhiTableProviderRecordRequest) {
  if (resourceKey !== RESOURCES.transactions || typeof rowIdentity !== "string" || !rowIdentity) {
    throw new PhiTableProviderError("record-not-found", "A transaction is read by its id.");
  }
  const payload = await readPhiTaxesJson(`${PHI_TAXES_API_PATH}/transactions/${encodeURIComponent(rowIdentity)}`, "The transaction", signal);
  if (!isPhiRecord(payload.transaction)) {
    throw new PhiTableProviderError("invalid-response", "The transaction is not in the shape Core states.");
  }
  return toPhiTaxesTransactionRecord(payload.transaction, listOf(payload.reversals), locale, timeZone, {
    reversal: readPhiTableParamText(params, PHI_TAXES_PARAM_KEYS.reversalText, "Reversal"),
    reinstatement: readPhiTableParamText(params, PHI_TAXES_PARAM_KEYS.reinstatementText, "Reinstatement"),
  });
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.transactions)?.resources ?? [];

export const PHI_TAXES_TRANSACTIONS_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.transactions,
  resources,
  query: queryTransactions,
  readRecord: readTransactionRecord,
};

export const PhiTaxesTransactionsTableProviderClient = createPhiTableProviderClient(PHI_TAXES_TRANSACTIONS_TABLE_PROVIDER_REGISTRATION);
