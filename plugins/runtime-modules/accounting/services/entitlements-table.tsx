"use client";

import { createPhiControlOptionsProviderClient } from "../../../../components/controls/phi-options-provider";
import { isPhiRecord } from "../../../../helpers/is-record";
import { readPhiJsonError, requestPhiJson, type PhiJsonReply } from "../../../../helpers/client-json-request";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableProviderRecordRequest,
} from "../../../../types/table-widget";
import { PHI_ACCOUNTING_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import {
  PHI_ACCOUNTING_ENTITLEMENT_PARAM_KEYS,
  PHI_ACCOUNTING_ENTITLEMENT_PRODUCTS_DATA_PROVIDER_KEY,
  PHI_ACCOUNTING_ENTITLEMENTS_DATA_PROVIDER_KEY,
  PHI_ACCOUNTING_ENTITLEMENTS_RESOURCE_KEYS,
} from "../ids";

const API_PATH = "/api/site/accounting/entitlements";
// What the Table shows before the reader picks another size; Core answers at most 100.
const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

/** One product an entry delivers, and how far it is delivered (`null` where nobody reported yet). */
export type PhiAccountingEntitlementDeliverable = {
  product: { id: string; title: string | null };
  delivery: {
    state: "pending" | "delivered" | "failed";
    link: { page: unknown; label: string } | null;
    reportedAt: string;
    reporter: { source: string; userId: number | null; name: string | null };
  } | null;
};

/** One entry as Core answers it to staff (phis-server docs/API.md, `GET /api/site/accounting/entitlements`). */
export type PhiAccountingEntitlementEntry = {
  entryId: number;
  product: { id: string; title: string | null };
  source: string;
  reference: string;
  standing: string;
  flags: number;
  startsAt: string;
  endsAt: string | null;
  until: string | null;
  subscription: { id: string; status: string; consumerAddonId: string } | null;
  quantity: number | null;
  deliveries: PhiAccountingEntitlementDeliverable[];
  createdAt: string;
  updatedAt: string;
};

/*
 * The entries this Provider answered, by id: the delivery Form opens on one of them (its `delivery` record)
 * and offers the products it delivers (the products Options Provider). Core has no read of one entry, and the
 * Form is only ever opened from a row of the Table, which has read it.
 */
const entriesById = new Map<number, PhiAccountingEntitlementEntry>();

function readRefusal(reply: PhiJsonReply<unknown>, subject: string) {
  return new PhiTableProviderError(
    "request-failed",
    readPhiJsonError(reply.payload, `${subject} failed with status ${reply.status}.`, ["error", "message"]),
  );
}

function isNamedProduct(value: unknown): value is { id: string; title: string | null } {
  return isPhiRecord(value) && typeof value.id === "string" && (value.title === null || typeof value.title === "string");
}

function isEntry(value: unknown): value is PhiAccountingEntitlementEntry {
  return isPhiRecord(value) &&
    typeof value.entryId === "number" &&
    isNamedProduct(value.product) &&
    typeof value.standing === "string" &&
    Array.isArray(value.deliveries) &&
    value.deliveries.every((entry) => isPhiRecord(entry) && isNamedProduct(entry.product) && (entry.delivery === null || isPhiRecord(entry.delivery)));
}

function readListAnswer(value: unknown) {
  if (!isPhiRecord(value) || !Array.isArray(value.entitlements) || !value.entitlements.every(isEntry) ||
    (value.cursor !== null && typeof value.cursor !== "string")) {
    throw new PhiTableProviderError("invalid-response", "The entitlements answer is not in the shape Core states.");
  }
  return { entries: value.entitlements as PhiAccountingEntitlementEntry[], cursor: value.cursor as string | null };
}

function readText(params: Record<string, unknown> | undefined, key: string, fallback: string) {
  const value = params?.[key];
  return typeof value === "string" && value ? value : fallback;
}

/** How far one product is delivered, in the Page's words: "PhiVision Pro: Delivered". */
function describeDelivery(deliverable: PhiAccountingEntitlementDeliverable, params: Record<string, unknown> | undefined) {
  const texts = params?.[PHI_ACCOUNTING_ENTITLEMENT_PARAM_KEYS.deliveryStateTexts];
  const state = deliverable.delivery?.state;
  const stateText = state
    ? (isPhiRecord(texts) && typeof texts[state] === "string" && texts[state]) || state
    : readText(params, PHI_ACCOUNTING_ENTITLEMENT_PARAM_KEYS.notReportedText, "Not reported");
  const template = readText(params, PHI_ACCOUNTING_ENTITLEMENT_PARAM_KEYS.deliveryText, "%1: %2");
  const values: Record<string, string> = { "%1": deliverable.product.title ?? deliverable.product.id, "%2": String(stateText) };
  return template.replace(/%[12]/gu, (placeholder) => values[placeholder] ?? placeholder);
}

/** One entry as a row: Core's fields, the subscription's state, and each product's delivery as a line. */
export function toPhiAccountingEntitlementRow(entry: PhiAccountingEntitlementEntry, params?: Record<string, unknown>): Record<string, unknown> {
  return {
    entryId: entry.entryId,
    productId: entry.product.id,
    productTitle: entry.product.title ?? entry.product.id,
    source: entry.source,
    reference: entry.reference,
    standing: entry.standing,
    startsAt: entry.startsAt,
    endsAt: entry.endsAt,
    until: entry.until,
    subscriptionId: entry.subscription?.id ?? null,
    subscriptionStatus: entry.subscription?.status ?? null,
    quantity: entry.quantity,
    deliveries: entry.deliveries.map((deliverable) => describeDelivery(deliverable, params)),
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

/**
 * One entry as the delivery Form opens on it: the entry named, how far each product is delivered now with
 * the words of its link, and its first product with that product's state, where the Form starts. The link
 * itself is not given: the Form sends one only where somebody sets it, and Core keeps the one there is.
 */
export function toPhiAccountingEntitlementDeliveryRecord(entry: PhiAccountingEntitlementEntry, params?: Record<string, unknown>) {
  const first = entry.deliveries[0] ?? null;
  return {
    entryId: entry.entryId,
    entry: [entry.product.title ?? entry.product.id, entry.reference].filter(Boolean).join(" · "),
    current: entry.deliveries
      .map((deliverable) => [describeDelivery(deliverable, params), deliverable.delivery?.link?.label].filter(Boolean).join(" · "))
      .join("\n") || null,
    product: first?.product.id ?? null,
    state: first?.delivery?.state ?? null,
  };
}

/** The member the Table is filtered to, as Core takes `userId`; null for nobody chosen. */
function readMember(request: PhiTableProviderQueryRequest) {
  const value = request.query.filters?.userId;
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  return /^[1-9][0-9]*$/u.test(text) ? text : null;
}

async function queryEntitlements(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (request.resourceKey !== PHI_ACCOUNTING_ENTITLEMENTS_RESOURCE_KEYS.entitlements) {
    throw new PhiTableProviderError("resource-not-found", `Unknown entitlements resource "${request.resourceKey}".`);
  }
  // Nobody chosen: nothing to ask, the empty state says to choose.
  const userId = readMember(request);
  if (!userId) return { rows: [], nextCursor: null };
  const { query } = request;
  const params = new URLSearchParams({
    userId,
    limit: String(Math.min(MAX_PAGE_SIZE, query.pageSize && query.pageSize > 0 ? query.pageSize : DEFAULT_PAGE_SIZE)),
  });
  if (query.cursor) params.set("cursor", query.cursor);
  const reply = await requestPhiJson(`${API_PATH}?${params.toString()}`, { signal: request.signal });
  if (!reply.ok) throw readRefusal(reply, "The entitlements");
  const { entries, cursor } = readListAnswer(reply.payload);
  for (const entry of entries) entriesById.set(entry.entryId, entry);
  return { rows: entries.map((entry) => toPhiAccountingEntitlementRow(entry, request.params)), nextCursor: cursor };
}

async function readDeliveryRecord({ resourceKey, rowIdentity, params }: PhiTableProviderRecordRequest) {
  if (resourceKey !== PHI_ACCOUNTING_ENTITLEMENTS_RESOURCE_KEYS.delivery) {
    throw new PhiTableProviderError("record-not-found", "An entry's delivery is read by its id.");
  }
  const entry = entriesById.get(Number(rowIdentity));
  if (!entry) throw new PhiTableProviderError("record-not-found", `Entry ${String(rowIdentity)} was not listed; read the list again.`);
  return toPhiAccountingEntitlementDeliveryRecord(entry, params);
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_ACCOUNTING_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_ACCOUNTING_ENTITLEMENTS_DATA_PROVIDER_KEY);

/** The registration itself, apart from the component, so the requests it makes can be read in a test. */
export const PHI_ACCOUNTING_ENTITLEMENTS_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_ACCOUNTING_ENTITLEMENTS_DATA_PROVIDER_KEY,
  resources: resources?.kind === "table" ? resources.resources : [],
  query: queryEntitlements,
  readRecord: readDeliveryRecord,
};

export const PhiAccountingEntitlementsTableProviderClient = createPhiTableProviderClient(
  PHI_ACCOUNTING_ENTITLEMENTS_TABLE_PROVIDER_REGISTRATION,
);

/** The products one entry delivers, by id, for the delivery Form's product choice. */
export function readPhiAccountingEntitlementProductOptions(entryId: unknown) {
  const entry = entriesById.get(Number(entryId));
  return (entry?.deliveries ?? []).map((deliverable) => ({
    value: deliverable.product.id,
    label: deliverable.product.title ?? deliverable.product.id,
  }));
}

/**
 * The products the entry the delivery Form holds delivers -- its own, each part of its bundle, and any a
 * report names that is no part any more -- as Core listed them with the entry.
 */
export const PhiAccountingEntitlementProductsOptionsProviderClient = createPhiControlOptionsProviderClient({
  key: PHI_ACCOUNTING_ENTITLEMENT_PRODUCTS_DATA_PROVIDER_KEY,
  resolve: (context) => ({ options: readPhiAccountingEntitlementProductOptions(context.dependencies.entryId) }),
});
