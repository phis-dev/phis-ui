"use client";

import {
  PhisBillingDocumentFlag,
  type PhisBillingDocument,
  type PhisBillingDocumentContent,
  type PhisBillingParty,
  type PhisBillingSettlement,
} from "@phis/contracts/billing";
import { formatPhisMoney } from "@phis/contracts/payments";
import { isPhiRecord } from "../../../../helpers/is-record";
import { readPhiJsonError, requestPhiJson, type PhiJsonReply } from "../../../../helpers/client-json-request";
import { readPhiTableStringFilter } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableProviderRecordRequest,
  type PhiTableQuery,
} from "../../../../types/table-widget";
import { PHI_BILLING_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import {
  PHI_BILLING_DOCUMENT_PARAM_KEYS,
  PHI_BILLING_DOCUMENT_RESOURCE_KEYS,
  PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_BILLING_SETTLEMENT_RESOURCE_KEY,
} from "../ids";

const ACCOUNT_PATH = "/api/site/account/billing-documents";
const ACCOUNTING_PATH = "/api/site/accounting/billing-documents";
// What a list shows before the reader picks another size; Core answers at most 100.
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

/*
 * Accounting's answers name who recorded a settlement or a write-off: `recordedByName`, the recording
 * member's display name, null where they have none or the issuer recorded it on its own.
 */
type NamedSettlement = PhisBillingSettlement & { recordedByName?: string | null };
type NamedWriteOff = NonNullable<PhisBillingDocument["writtenOff"]> & { recordedByName?: string | null };

/*
 * A list row as Core answers it: the document without its content (the staff record and the person's own
 * detail have it), and `payPath`, where the person pays it online (their own list only). Settlements, the
 * write-off, `dueAt` and `creditedMinor` are read as optional: a row without them shows nothing for them.
 */
type ListedDocument = Omit<PhisBillingDocument, "content" | "settlements" | "writtenOff" | "dueAt" | "creditedMinor"> & {
  content?: PhisBillingDocumentContent | null;
  settlements?: readonly NamedSettlement[];
  writtenOff?: NamedWriteOff | null;
  dueAt?: string | null;
  creditedMinor?: string;
  payPath?: string | null;
};

/** The payment states that leave something open: the ones a payment is recorded for or written off. */
const OPEN_STATES: ReadonlySet<string> = new Set(["open", "partially-paid"]);

/*
 * The numbers of the documents this Provider answered, by id: a credit note or a reminder names its
 * invoice by id (`correctsId`), and the list answers no number for it. Where the invoice was among the
 * rows read, the row says which one it belongs to.
 */
const numbersById = new Map<string, string>();

function readRefusal(reply: PhiJsonReply<unknown>, subject: string) {
  return new PhiTableProviderError(
    "request-failed",
    readPhiJsonError(reply.payload, `${subject} failed with status ${reply.status}.`, ["error", "message"]),
  );
}

function isListedDocument(value: unknown): value is ListedDocument {
  return isPhiRecord(value) &&
    typeof value.id === "string" &&
    typeof value.kind === "string" &&
    typeof value.label === "string" &&
    typeof value.issuedAt === "string" &&
    typeof value.status === "string" &&
    typeof value.flags === "number" &&
    isPhiRecord(value.issuer) &&
    isPhiRecord(value.source) &&
    isPhiRecord(value.total);
}

function readListAnswer(value: unknown) {
  if (!isPhiRecord(value) || !Array.isArray(value.documents) || !value.documents.every(isListedDocument) ||
    (value.cursor !== null && typeof value.cursor !== "string")) {
    throw new PhiTableProviderError("invalid-response", "The billing documents answer is not in the shape Core states.");
  }
  return { documents: value.documents as ListedDocument[], cursor: value.cursor as string | null };
}

/**
 * The bits of `flags` as one tag each, for the marks a row shows: `issuedByCore` on a reminder Core issued
 * on the merchant's behalf, `dunningEnded` on an invoice Core reminds of no more (contracts 0.11.1).
 */
function readMarks(flags: number) {
  return [
    ...((flags & PhisBillingDocumentFlag.Voided) !== 0 ? ["voided"] : []),
    ...((flags & PhisBillingDocumentFlag.Credited) !== 0 ? ["credited"] : []),
    ...((flags & PhisBillingDocumentFlag.Detached) !== 0 ? ["detached"] : []),
    ...((flags & PhisBillingDocumentFlag.IssuedByCore) !== 0 ? ["issuedByCore"] : []),
    ...((flags & PhisBillingDocumentFlag.DunningEnded) !== 0 ? ["dunningEnded"] : []),
  ];
}

/**
 * How the document reaches its buyer (`delivery`, contracts 0.11.1): the way, when it went out and the
 * same in the Page's words, and what Accounting may still do about it -- one on paper waiting to go out
 * is marked sent once printed, and one still to go out changes its way. Nothing for a document Core does
 * not deliver (`null`: a receipt, a Provider's, a guest's the issuer hands on itself).
 */
function readDelivery(document: ListedDocument, params: Record<string, unknown> | undefined, locale: string, timeZone: string) {
  const delivery = document.delivery ?? null;
  if (!delivery) return { delivery: null, deliveredAt: null, deliveryLine: null, printPending: false, toEmail: false, toPaper: false };
  const waiting = delivery.at === null;
  const live = document.status !== "voided" && document.status !== "failed";
  return {
    delivery: delivery.channel,
    deliveredAt: delivery.at,
    deliveryLine: waiting
      ? readParamText(params, PHI_BILLING_DOCUMENT_PARAM_KEYS.deliveryPendingText, "Not sent yet", false)
      : readParamText(params, PHI_BILLING_DOCUMENT_PARAM_KEYS.deliverySentText, "Sent %1").replace("%1", formatInstant(delivery.at!, locale, timeZone)),
    printPending: waiting && delivery.channel === "paper" && document.status === "available",
    toEmail: waiting && live && delivery.channel === "paper",
    toPaper: waiting && live && delivery.channel === "email",
  };
}

/** A text the Page hands its binding (`PHI_BILLING_DOCUMENT_PARAM_KEYS`), or the English where it hands none. */
function readParamText(params: Record<string, unknown> | undefined, key: string, fallback: string, placeholder = true) {
  const value = params?.[key];
  return typeof value === "string" && (placeholder ? value.includes("%1") : Boolean(value.trim())) ? value : fallback;
}

function readForInvoiceText(params: Record<string, unknown> | undefined) {
  return readParamText(params, PHI_BILLING_DOCUMENT_PARAM_KEYS.forInvoiceText, "For invoice %1");
}

/** An instant as the day it falls on in the Site's time zone, `YYYY-MM-DD`, as a day field and renderer take it. */
function dayIn(value: string | number | null, timeZone: string) {
  if (value === null) return null;
  const time = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(time)) return null;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(time);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** What is still open of a document with a payment state that leaves something open, in minor units; else null. */
function readOpenMinor(document: ListedDocument) {
  const state = document.paymentState;
  if (!state || !OPEN_STATES.has(state.state)) return null;
  try {
    const open = BigInt(document.total.minor) - BigInt(document.creditedMinor ?? "0") - BigInt(state.paidMinor);
    return open > BigInt(0) ? open.toString() : null;
  } catch {
    return null;
  }
}

/** Core's payment state, or `overdue` for one that leaves something open past its due date. */
function readPaymentStatus(document: ListedDocument, now: number) {
  const state = document.paymentState?.state ?? null;
  if (state === null || !OPEN_STATES.has(state) || !document.dueAt) return state;
  const due = Date.parse(document.dueAt);
  return Number.isFinite(due) && due < now ? "overdue" : state;
}

/** One document as a row of either list: Core's list fields and what the Page reads off them. */
export function toPhiBillingDocumentRow(
  document: ListedDocument,
  params?: Record<string, unknown>,
  locale = "en",
  timeZone = "UTC",
  now = Date.now(),
): Record<string, unknown> {
  const correctsNumber = document.correctsId ? numbersById.get(document.correctsId) ?? null : null;
  const openMinor = readOpenMinor(document);
  const openAmount = openMinor === null ? null : { currency: document.total.currency, minor: openMinor };
  const credited = document.creditedMinor && document.creditedMinor !== "0"
    ? { currency: document.total.currency, minor: document.creditedMinor }
    : null;
  return {
    id: document.id,
    kind: document.kind,
    number: document.number,
    label: document.label,
    issuerName: document.issuer.name,
    issuerKind: document.issuer.kind,
    sourceAddonId: document.source.addonId,
    consumerAddonId: document.consumerAddonId,
    reference: document.reference,
    issuedAt: document.issuedAt,
    total: document.total,
    presentment: document.presentment,
    status: document.status,
    paymentState: document.paymentState?.state ?? null,
    paymentStatus: readPaymentStatus(document, now),
    dueAt: document.dueAt ? dayIn(document.dueAt, timeZone) : null,
    openAmount,
    openLabel: openAmount
      ? readParamText(params, PHI_BILLING_DOCUMENT_PARAM_KEYS.openText, "%1 open").replace("%1", formatPhisMoney(openAmount, locale))
      : null,
    credited,
    payPath: typeof document.payPath === "string" && document.payPath ? document.payPath : null,
    // Accounting records a payment for a merchant's document, or writes it off, while something is open.
    settleable: document.issuer.kind === "merchant" && openMinor !== null &&
      document.status !== "voided" && document.status !== "failed",
    marks: readMarks(document.flags),
    correctsNumber,
    correctsLabel: correctsNumber ? readForInvoiceText(params).replace("%1", correctsNumber) : null,
    retainUntil: document.retainUntil,
    available: document.status === "available",
    ...readDelivery(document, params, locale, timeZone),
  };
}

function readFilterList(query: PhiTableQuery, key: string) {
  const value = query.filters?.[key];
  const values = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return values.filter((entry): entry is string => typeof entry === "string" && Boolean(entry.trim()));
}

/*
 * A day of the period filter as the instant Core compares with: its start, in UTC, and for the end the
 * start of the day after, since Core's `to` is exclusive. A full instant passes as it is.
 */
function readPeriodBound(value: string, end: boolean) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return value;
  const day = new Date(`${value}T00:00:00.000Z`);
  if (end) day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString();
}

function buildListParams(request: PhiTableProviderQueryRequest) {
  const { query, resourceKey } = request;
  const params = new URLSearchParams({
    limit: String(Math.min(MAX_PAGE_SIZE, query.pageSize && query.pageSize > 0 ? query.pageSize : DEFAULT_PAGE_SIZE)),
  });
  if (query.cursor) params.set("cursor", query.cursor);
  const kinds = readFilterList(query, "kinds");
  if (kinds.length > 0) params.set("kinds", kinds.join(","));
  if (resourceKey === PHI_BILLING_DOCUMENT_RESOURCE_KEYS.own) {
    const year = readPhiTableStringFilter(query, "year");
    if (year) params.set("year", year);
    return params;
  }
  const search = query.search?.trim() ?? "";
  if (search) params.set("q", search);
  for (const key of ["userId", "issuerKind", "issuer", "source", "paymentState"] as const) {
    const value = query.filters?.[key];
    const text = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
    if (text) params.set(key, text);
  }
  const statuses = readFilterList(query, "status");
  if (statuses.length > 0) params.set("status", statuses.join(","));
  const from = readPhiTableStringFilter(query, "from");
  const to = readPhiTableStringFilter(query, "to");
  if (from) params.set("from", readPeriodBound(from, false));
  if (to) params.set("to", readPeriodBound(to, true));
  return params;
}

/** Where a resource's documents are opened and acted on: the person's own, or Accounting's for every staff list. */
function pathOf(resourceKey: string) {
  if (resourceKey === PHI_BILLING_DOCUMENT_RESOURCE_KEYS.own) return ACCOUNT_PATH;
  if (resourceKey === PHI_BILLING_DOCUMENT_RESOURCE_KEYS.site || resourceKey === PHI_BILLING_DOCUMENT_RESOURCE_KEYS.toPrint ||
    resourceKey === PHI_BILLING_DOCUMENT_RESOURCE_KEYS.dunning) return ACCOUNTING_PATH;
  throw new PhiTableProviderError("resource-not-found", `Unknown billing documents resource "${resourceKey}".`);
}

function pageLimit(request: PhiTableProviderQueryRequest) {
  const { pageSize } = request.query;
  return String(Math.min(MAX_PAGE_SIZE, pageSize && pageSize > 0 ? pageSize : DEFAULT_PAGE_SIZE));
}

/** "To print" (`GET .../billing-documents/to-print`): available documents on paper not gone out yet, oldest first. */
async function queryToPrint(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const params = new URLSearchParams({ limit: pageLimit(request) });
  if (request.query.cursor) params.set("cursor", request.query.cursor);
  const reply = await requestPhiJson(`${ACCOUNTING_PATH}/to-print?${params.toString()}`, { signal: request.signal });
  if (!reply.ok) throw readRefusal(reply, "The documents to print");
  const { documents, cursor } = readListAnswer(reply.payload);
  for (const document of documents) if (document.number) numbersById.set(document.id, document.number);
  const now = Date.now();
  return {
    rows: documents.map((document) => toPhiBillingDocumentRow(document, request.params, request.locale, request.timeZone, now)),
    nextCursor: cursor,
  };
}

type DunningNext =
  | { action: "wait"; reason: "not-due" | "not-sent" | "pending"; at: string | null }
  | { action: "remind"; level: number; at: null }
  | { action: "end"; at: null };

type DunningRow = { invoice: ListedDocument; level: number | null; reminders: ListedDocument[]; next: DunningNext | null };

function isDunningRow(value: unknown): value is DunningRow {
  return isPhiRecord(value) && isListedDocument(value.invoice) &&
    (value.level === null || typeof value.level === "number") &&
    Array.isArray(value.reminders) && value.reminders.every(isListedDocument) &&
    (value.next === null || (isPhiRecord(value.next) && typeof value.next.action === "string"));
}

function levelText(params: Record<string, unknown> | undefined, level: number) {
  const texts = params?.[PHI_BILLING_DOCUMENT_PARAM_KEYS.levelTexts];
  const text = isPhiRecord(texts) ? texts[String(level)] : undefined;
  return typeof text === "string" && text ? text : String(level);
}

/**
 * One invoice of the dunning list as a row: the invoice's list row, the highest level reminded of so far,
 * its reminders by number, and what Core does next -- the step as one value, and its day or level in the
 * Page's words. `next` is null once the dunning ended.
 */
export function toPhiBillingDunningRow(
  entry: DunningRow,
  params?: Record<string, unknown>,
  locale = "en",
  timeZone = "UTC",
  now = Date.now(),
): Record<string, unknown> {
  const next = entry.next;
  const step = next === null ? null : next.action === "wait" ? next.reason : next.action;
  const nextLine = next === null ? null
    : next.action === "remind" ? levelText(params, next.level)
      : next.action === "wait" && next.at
        ? readParamText(params, PHI_BILLING_DOCUMENT_PARAM_KEYS.nextAtText, "On %1").replace("%1", formatDay(next.at, locale, timeZone))
        : null;
  return {
    ...toPhiBillingDocumentRow(entry.invoice, params, locale, timeZone, now),
    level: entry.level === null ? null : String(entry.level),
    reminderNumbers: entry.reminders.map((reminder) => reminder.number ?? reminder.label),
    next: step,
    nextLine,
  };
}

/**
 * The dunning list (`GET /api/site/accounting/dunning`): `running` while Core still reminds, `ended` with
 * the filter `ended` switched on -- the invoices whose last level passed, to be written off, credited or
 * handed to collection. Longest overdue first.
 */
async function queryDunning(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const params = new URLSearchParams({ limit: pageLimit(request), state: request.query.filters?.ended === true ? "ended" : "running" });
  if (request.query.cursor) params.set("cursor", request.query.cursor);
  const reply = await requestPhiJson(`/api/site/accounting/dunning?${params.toString()}`, { signal: request.signal });
  if (!reply.ok) throw readRefusal(reply, "The dunning list");
  const payload = reply.payload;
  if (!isPhiRecord(payload) || !Array.isArray(payload.rows) || !payload.rows.every(isDunningRow) ||
    (payload.cursor !== null && typeof payload.cursor !== "string")) {
    throw new PhiTableProviderError("invalid-response", "The dunning answer is not in the shape Core states.");
  }
  const now = Date.now();
  return {
    rows: (payload.rows as DunningRow[]).map((entry) => toPhiBillingDunningRow(entry, request.params, request.locale, request.timeZone, now)),
    nextCursor: payload.cursor as string | null,
  };
}

async function queryDocuments(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (request.resourceKey === PHI_BILLING_DOCUMENT_RESOURCE_KEYS.toPrint) return await queryToPrint(request);
  if (request.resourceKey === PHI_BILLING_DOCUMENT_RESOURCE_KEYS.dunning) return await queryDunning(request);
  const path = pathOf(request.resourceKey);
  const reply = await requestPhiJson(`${path}?${buildListParams(request).toString()}`, { signal: request.signal });
  if (!reply.ok) throw readRefusal(reply, "The billing documents");
  const { documents, cursor } = readListAnswer(reply.payload);
  for (const document of documents) if (document.number) numbersById.set(document.id, document.number);
  const now = Date.now();
  return {
    rows: documents.map((document) => toPhiBillingDocumentRow(document, request.params, request.locale, request.timeZone, now)),
    nextCursor: cursor,
  };
}

function formatParty(party: PhisBillingParty | null) {
  if (!party) return null;
  const place = [party.postalCode, party.city].filter(Boolean).join(" ");
  return [party.name, ...party.addressLines, [place, party.country].filter(Boolean).join(", "), party.taxId]
    .filter((line): line is string => typeof line === "string" && Boolean(line.trim()))
    .join(" · ");
}

/** A line as printed: quantity, unit, description and amount, in the reader's language. */
function formatLines(content: PhisBillingDocumentContent, locale: string) {
  return content.lines.map((line) => [
    [line.quantity, line.unit].filter(Boolean).join(" "),
    line.description,
    formatPhisMoney({ currency: content.currency, minor: line.lineMinor }, locale),
  ].filter(Boolean).join(" · ")).join("\n");
}

function formatFile(file: ListedDocument["file"], locale: string) {
  if (!file) return null;
  const kilobytes = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(file.byteSize / 1024);
  return `${file.contentType === "application/pdf" ? "PDF" : "HTML"}, ${kilobytes} KB`;
}

/** A day as the reader reads it, in the Site's time zone. */
function formatDay(value: string, locale: string, timeZone: string) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone }).format(time) : value;
}

function readMethodText(params: Record<string, unknown> | undefined, method: string) {
  const texts = params?.[PHI_BILLING_DOCUMENT_PARAM_KEYS.methodTexts];
  const text = isPhiRecord(texts) ? texts[method] : undefined;
  return typeof text === "string" && text ? text : method;
}

function recordedBy(params: Record<string, unknown> | undefined, name: string | null | undefined) {
  return name ? readParamText(params, PHI_BILLING_DOCUMENT_PARAM_KEYS.recordedByText, "Recorded by %1").replace("%1", name) : null;
}

/*
 * The money received, one line each, oldest first: the day, the amount, how it came, the bank's or payer's
 * reference and who recorded it -- by the name Core answers (`recordedByName`), never the subject, which
 * names nobody a reader knows; nothing where Core names nobody.
 */
function formatSettlements(document: ListedDocument, locale: string, timeZone: string, params?: Record<string, unknown>) {
  const settlements = document.settlements ?? [];
  if (settlements.length === 0) return null;
  return settlements.map((settlement) => [
    formatDay(settlement.at, locale, timeZone),
    formatPhisMoney({ currency: document.total.currency, minor: settlement.minor }, locale),
    readMethodText(params, settlement.method),
    settlement.reference,
    recordedBy(params, settlement.recordedByName),
  ].filter((part): part is string => typeof part === "string" && Boolean(part.trim())).join(" · ")).join("\n");
}

function formatWriteOff(document: ListedDocument, locale: string, timeZone: string, params?: Record<string, unknown>) {
  const writtenOff = document.writtenOff;
  if (!writtenOff) return null;
  return [formatDay(writtenOff.at, locale, timeZone), writtenOff.reason, recordedBy(params, writtenOff.recordedByName)]
    .filter((part): part is string => typeof part === "string" && Boolean(part.trim())).join(" · ");
}

/** An invoice's reminders, one line each: the number, the level and the new due date. Null for none. */
function formatReminders(corrections: readonly ListedDocument[], locale: string, timeZone: string, params?: Record<string, unknown>) {
  const reminders = corrections.filter((entry) => entry.kind === "reminder");
  if (reminders.length === 0) return null;
  return reminders.map((reminder) => {
    const level = reminder.content?.reminder?.level;
    const due = reminder.dueAt ?? reminder.content?.payment?.dueAt ?? null;
    const terms = typeof level === "number" && due
      ? readParamText(params, PHI_BILLING_DOCUMENT_PARAM_KEYS.reminderText, "Level %1, due %2")
        .replace("%1", String(level)).replace("%2", formatDay(due, locale, timeZone))
      : null;
    return [reminder.number ?? reminder.label, terms].filter(Boolean).join(" · ");
  }).join("\n");
}

/** An instant as the reader reads it, day and time, in the Site's time zone. */
function formatInstant(value: string, locale: string, timeZone: string) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone }).format(time) : value;
}

/*
 * Where Core's rendering of the file stands, while it waits (`PhisBillingDocument.rendering`, `pending`): how
 * often it was tried and when it is tried next, and why the last try failed, in an operator's words. Nothing
 * once it is rendered or skipped, or for a document Core does not render.
 */
function readRendering(document: ListedDocument, locale: string, timeZone: string, params?: Record<string, unknown>) {
  const rendering = document.rendering;
  if (!rendering || rendering.state !== "pending") return { renderingLine: null, renderingError: null };
  const next = rendering.nextAttemptAt ? formatInstant(rendering.nextAttemptAt, locale, timeZone) : null;
  return {
    renderingLine: next
      ? readParamText(params, PHI_BILLING_DOCUMENT_PARAM_KEYS.renderingText, "Waiting to be rendered: %1 attempts so far, the next at %2")
        .replace(/%1|%2/gu, (placeholder) => placeholder === "%1" ? String(rendering.attempts) : next)
      : null,
    renderingError: rendering.error,
  };
}

/** An IBAN as it is printed and typed: in groups of four. */
function formatIban(iban: string | null) {
  return iban ? iban.replace(/\s+/gu, "").replace(/(.{4})(?=.)/gu, "$1 ") : null;
}

/**
 * A creditor reference as a payment slip prints it: a Swiss QR reference as two digits and groups of five, an
 * ISO 11649 reference (`RF...`) in groups of four.
 */
function formatReference(payment: NonNullable<PhisBillingDocumentContent["payment"]>) {
  const reference = payment.reference?.replace(/\s+/gu, "") ?? null;
  if (!reference) return null;
  if (payment.referenceType === "qr-reference") return `${reference.slice(0, 2)} ${reference.slice(2).replace(/(.{5})(?=.)/gu, "$1 ")}`.trim();
  if (payment.referenceType === "iso11649") return reference.replace(/(.{4})(?=.)/gu, "$1 ");
  return reference;
}

/** The taxes of the totals, one line each: rate and jurisdiction, the base and the tax, as printed. */
function formatTaxes(content: PhisBillingDocumentContent, locale: string, params?: Record<string, unknown>) {
  const template = readParamText(params, PHI_BILLING_DOCUMENT_PARAM_KEYS.taxText, "Tax %1 on %2: %3");
  const lines = content.totals.taxes.map((tax) => {
    const values: Record<string, string> = {
      "%1": [tax.rate ? `${tax.rate}%` : null, tax.jurisdiction].filter(Boolean).join(" "),
      "%2": formatPhisMoney(tax.base, locale),
      "%3": formatPhisMoney(tax.tax, locale),
    };
    return template.replace(/%[123]/gu, (placeholder) => values[placeholder] ?? placeholder).replace(/\s{2,}/gu, " ").trim();
  });
  return lines.length > 0 ? lines.join("\n") : null;
}

/**
 * One of the person's own documents for the detail of "Invoices and receipts"
 * (`GET /api/site/account/billing-documents/{id}`): the list row, and from its content how to pay it -- the
 * due date, IBAN and BIC, the reference as printed and the payment code's payload as text (its file prints
 * the code itself) -- and its lines and totals. A Provider's document has no content and shows only the row.
 */
export function toPhiBillingOwnDocumentRecord(
  document: ListedDocument,
  locale: string,
  params?: Record<string, unknown>,
  timeZone = "UTC",
): Record<string, unknown> {
  const content = document.content ?? null;
  const payment = content?.payment ?? null;
  return {
    ...toPhiBillingDocumentRow(document, params, locale, timeZone),
    dueAt: dayIn(document.dueAt ?? payment?.dueAt ?? null, timeZone),
    iban: formatIban(payment?.iban ?? null),
    bic: payment?.bic ?? null,
    paymentReference: payment ? formatReference(payment) : null,
    paymentCode: payment?.paymentCode?.payload ?? null,
    lines: content ? formatLines(content, locale) : null,
    net: content?.totals.net ?? null,
    taxLines: content ? formatTaxes(content, locale, params) : null,
  };
}

/**
 * One document for the staff record: the list row, and what only the detail answers -- the structured
 * content written out, the file, the series it was numbered from, the invoice it refers to, the credit notes
 * and reminders that refer to it, the money received and a write-off, and why it was voided.
 */
export function toPhiBillingDocumentRecord(answer: {
  document: ListedDocument;
  corrections: readonly ListedDocument[];
  corrected: ListedDocument | null;
  series: { label: string; template: string } | null;
  voidReason: string | null;
}, locale: string, params?: Record<string, unknown>, timeZone = "UTC"): Record<string, unknown> {
  const { document } = answer;
  const content = document.content ?? null;
  const correctsNumber = answer.corrected?.number ?? null;
  return {
    ...toPhiBillingDocumentRow(document, params, locale, timeZone),
    correctsNumber,
    correctsLabel: correctsNumber ? readForInvoiceText(params).replace("%1", correctsNumber) : null,
    fileLabel: formatFile(document.file, locale),
    seriesLabel: answer.series ? `${answer.series.label} (${answer.series.template})` : null,
    voidReason: answer.voidReason,
    correctionNumbers: answer.corrections.map((entry) => entry.number ?? entry.label),
    paymentId: document.payment?.paymentId ?? null,
    subscriptionId: document.subscription?.subscriptionId ?? null,
    seller: content ? formatParty(content.seller) : null,
    buyer: content ? formatParty(content.buyer) : null,
    lines: content ? formatLines(content, locale) : null,
    dueAt: dayIn(document.dueAt ?? content?.payment?.dueAt ?? null, timeZone),
    notes: content?.notes ?? null,
    settlementLines: formatSettlements(document, locale, timeZone, params),
    writtenOffLine: formatWriteOff(document, locale, timeZone, params),
    reminderLines: formatReminders(answer.corrections, locale, timeZone, params),
    ...readRendering(document, locale, timeZone, params),
    retryable: document.status === "failed" && document.source.kind === "provider",
  };
}

/**
 * One merchant document as Accounting's payment and write-off Forms open on it: its line, its total and what
 * is open, today as the day the money arrived, its currency and what is open as the amount (the `money`
 * field's value, as Core takes `amount`), a bank transfer as the method, and an idempotency key made for this
 * read -- each dialog that opens reads anew, so one dialog's repeated submits are one payment and a second
 * dialog is a second.
 */
export function toPhiBillingSettlementRecord(document: ListedDocument, locale: string, timeZone: string, idempotencyKey: string) {
  const openMinor = readOpenMinor(document);
  return {
    id: document.id,
    document: [document.number, document.label].filter(Boolean).join(" · "),
    total: formatPhisMoney(document.total, locale),
    open: openMinor === null ? null : formatPhisMoney({ currency: document.total.currency, minor: openMinor }, locale),
    at: dayIn(Date.now(), timeZone),
    currency: document.total.currency,
    amount: openMinor === null ? null : { currency: document.total.currency, minor: openMinor },
    method: "transfer",
    reference: null,
    idempotencyKey,
  };
}

async function readStaffDocument(id: string, signal: AbortSignal) {
  const reply = await requestPhiJson(`${ACCOUNTING_PATH}/${encodeURIComponent(id)}`, { signal });
  if (reply.status === 404) throw new PhiTableProviderError("record-not-found", `No billing document ${id}.`);
  if (!reply.ok) throw readRefusal(reply, "The billing document");
  const payload = reply.payload;
  if (!isPhiRecord(payload) || !isListedDocument(payload.document) || !Array.isArray(payload.corrections)) {
    throw new PhiTableProviderError("invalid-response", "The billing document answer is not in the shape Core states.");
  }
  return payload as Record<string, unknown> & { document: ListedDocument; corrections: unknown[] };
}

/** One of the person's own documents with its content (`GET /api/site/account/billing-documents/{id}`). */
async function readOwnDocument(id: string, signal: AbortSignal) {
  const reply = await requestPhiJson(`${ACCOUNT_PATH}/${encodeURIComponent(id)}`, { signal });
  if (reply.status === 404) throw new PhiTableProviderError("record-not-found", `No billing document ${id}.`);
  if (!reply.ok) throw readRefusal(reply, "The billing document");
  const payload = reply.payload;
  if (!isPhiRecord(payload) || !isListedDocument(payload.document)) {
    throw new PhiTableProviderError("invalid-response", "The billing document answer is not in the shape Core states.");
  }
  return payload.document;
}

async function readDocumentRecord({ resourceKey, rowIdentity, locale, timeZone, params, signal }: PhiTableProviderRecordRequest) {
  if (typeof rowIdentity !== "string" || !rowIdentity) {
    throw new PhiTableProviderError("record-not-found", "A billing document is read by its id.");
  }
  if (resourceKey === PHI_BILLING_DOCUMENT_RESOURCE_KEYS.own) {
    return toPhiBillingOwnDocumentRecord(await readOwnDocument(rowIdentity, signal), locale, params, timeZone);
  }
  if (resourceKey !== PHI_BILLING_DOCUMENT_RESOURCE_KEYS.site && resourceKey !== PHI_BILLING_SETTLEMENT_RESOURCE_KEY) {
    throw new PhiTableProviderError("resource-not-found", `Unknown billing documents resource "${resourceKey}".`);
  }
  const payload = await readStaffDocument(rowIdentity, signal);
  if (resourceKey === PHI_BILLING_SETTLEMENT_RESOURCE_KEY) {
    return toPhiBillingSettlementRecord(payload.document, locale, timeZone, crypto.randomUUID());
  }
  return toPhiBillingDocumentRecord({
    document: payload.document,
    corrections: payload.corrections.filter(isListedDocument),
    corrected: isListedDocument(payload.corrected) ? payload.corrected : null,
    series: isPhiRecord(payload.series) && typeof payload.series.label === "string" && typeof payload.series.template === "string"
      ? { label: payload.series.label, template: payload.series.template }
      : null,
    voidReason: typeof payload.voidReason === "string" ? payload.voidReason : null,
  }, locale, params, timeZone);
}

/**
 * Open and Download: Core signs an address for the one document, valid for minutes, and the browser goes
 * there -- a file to show in a tab of its own, or one to save, which leaves the Page where it is.
 */
async function openDocument(request: PhiTableProviderMutationRequest, id: string, disposition: "inline" | "attachment") {
  const reply = await requestPhiJson<{ url?: unknown }>(`${pathOf(request.resourceKey)}/${encodeURIComponent(id)}/open`, {
    method: "POST",
    body: { disposition },
    signal: request.signal,
  });
  if (!reply.ok) throw readRefusal(reply, disposition === "inline" ? "Opening the document" : "Downloading the document");
  const url = reply.payload?.url;
  if (typeof url !== "string" || !url) {
    throw new PhiTableProviderError("invalid-response", "Core answered no address for the document.");
  }
  if (disposition === "inline") window.open(url, "_blank", "noopener,noreferrer");
  else window.location.assign(url);
  return { status: "accepted", invalidation: "none" } satisfies PhiTableProviderMutationResult;
}

/** The delivery acts by action key, as Core takes them (`POST .../billing-documents/{id}/delivery`). */
const DELIVERY_ACTIONS: Readonly<Record<string, "sent" | "email" | "paper">> = {
  markSent: "sent",
  deliverByEmail: "email",
  deliverOnPaper: "paper",
};

async function mutateDocuments(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  if (request.kind !== "action") {
    throw new PhiTableProviderError("mutation-not-supported", "Billing documents are never edited.");
  }
  const id = typeof request.rowIdentity === "string" ? request.rowIdentity : "";
  if (!id) throw new PhiTableProviderError("invalid-action-value", `"${request.actionKey}" acts on one document.`);
  if (request.actionKey === "open") return await openDocument(request, id, "inline");
  if (request.actionKey === "download") return await openDocument(request, id, "attachment");
  const delivery = DELIVERY_ACTIONS[request.actionKey];
  if (delivery && request.resourceKey !== PHI_BILLING_DOCUMENT_RESOURCE_KEYS.own) {
    const reply = await requestPhiJson(`${ACCOUNTING_PATH}/${encodeURIComponent(id)}/delivery`, {
      method: "POST",
      body: { action: delivery },
      signal: request.signal,
    });
    if (!reply.ok) throw readRefusal(reply, "Changing the delivery");
    // Marked sent, it leaves "to print"; its acts change with its delivery: the list is read again.
    return { status: "accepted", invalidation: "view" };
  }
  if (request.actionKey === "retry" && request.resourceKey === PHI_BILLING_DOCUMENT_RESOURCE_KEYS.site) {
    const reply = await requestPhiJson(`${ACCOUNTING_PATH}/${encodeURIComponent(id)}/retry`, { method: "POST", signal: request.signal });
    if (!reply.ok) throw readRefusal(reply, "Fetching the document again");
    // Its state is another now: the list is read again rather than patched.
    return { status: "accepted", invalidation: "view" };
  }
  throw new PhiTableProviderError("action-not-supported", `Unsupported billing documents action "${request.actionKey}".`);
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_BILLING_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.documents)?.resources ?? [];

/** The registration itself, apart from the component, so the requests it makes can be read in a test. */
export const PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.documents,
  resources,
  query: queryDocuments,
  readRecord: readDocumentRecord,
  mutate: mutateDocuments,
};

export const PhiBillingDocumentsTableProviderClient = createPhiTableProviderClient(
  PHI_BILLING_DOCUMENTS_TABLE_PROVIDER_REGISTRATION,
);
