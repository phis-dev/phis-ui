"use client";

import { PhisTaxRateFlag } from "@phis/contracts/taxes";
import { readPhiTableStringFilter } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableProviderRecordRequest,
} from "../../../../types/table-widget";
import { PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_TAXES_RESOURCE_KEYS as RESOURCES, PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import {
  phiTaxesProfilePath,
  readPhiTaxesJson,
  readPhiTaxesList,
  readPhiTaxesText,
  readPhiTaxesToday,
  resolvePhiTaxesRatesProfile,
} from "./shared";

/*
 * The rows and registrations this Provider answered, by id: the close proposal and the end of a
 * registration open on the row they were chosen from, and Core has no route for one row.
 */
const rowsById = new Map<string, Record<string, unknown>>();

/** A rate row in one line, as the close proposal names it: `DE · standard · taxable 19 % · MwSt. (DE)`. */
export function describePhiTaxesRate(row: Record<string, unknown>) {
  const place = [row.country, row.region].filter((part) => typeof part === "string" && part).join(" ");
  const rate = row.taxability === "taxable" ? `${String(row.taxability)} ${String(row.rate)} %` : String(row.taxability);
  return `${place} · ${String(row.category)} · ${rate} · ${String(row.label)} (${String(row.jurisdiction)})`;
}

/**
 * One rate row as the Table and the close proposal read it: Core's fields, its bits and `silentSince` as
 * one tag each, its bits as a proposal sends them (`flags`), and the proposals' own `rateId` and
 * `summary`, the dialog's title.
 */
export function toPhiTaxesRateRow(rate: Record<string, unknown>, profile: string): Record<string, unknown> {
  const flags = typeof rate.flags === "number" ? rate.flags : 0;
  const silentSince = readPhiTaxesText(rate.silentSince);
  const proposed = [
    ...((flags & PhisTaxRateFlag.ReverseChargeEligible) !== 0 ? ["reverse-charge"] : []),
    ...((flags & PhisTaxRateFlag.Sourced) !== 0 ? ["sourced"] : []),
  ];
  const row = {
    id: rate.id,
    profile,
    country: rate.country,
    region: readPhiTaxesText(rate.region),
    category: rate.category,
    taxability: rate.taxability,
    rate: rate.rate,
    jurisdiction: rate.jurisdiction,
    label: rate.label,
    validFrom: rate.validFrom,
    validTo: readPhiTaxesText(rate.validTo),
    marks: [...proposed, ...(silentSince ? ["silent"] : [])],
    flags: proposed,
    checkedAt: readPhiTaxesText(rate.checkedAt),
    silentSince,
    rateId: rate.id,
  };
  return { ...row, summary: describePhiTaxesRate(row) };
}

/** One registration as the Table and the end Form read it; `ended` once its last day is past. */
export function toPhiTaxesRegistrationRow(registration: Record<string, unknown>, profile: string, today: string) {
  const expiresAt = readPhiTaxesText(registration.expiresAt);
  return {
    id: registration.id,
    profile,
    jurisdiction: registration.jurisdiction,
    kind: registration.kind,
    taxId: readPhiTaxesText(registration.taxId),
    activeFrom: registration.activeFrom,
    expiresAt,
    ended: expiresAt !== null && expiresAt < today,
  };
}

/** The rates request: the rows on the day the filter names (today when none), or every row. */
export function buildPhiTaxesRatesParams(query: PhiTableProviderQueryRequest["query"]) {
  const params = new URLSearchParams();
  if (query.filters?.all === true) params.set("all", "1");
  else {
    const on = readPhiTableStringFilter(query, "on");
    if (on) params.set("on", on);
  }
  return params;
}

async function queryRates(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const { resourceKey, query, signal } = request;
  if (resourceKey !== RESOURCES.rates && resourceKey !== RESOURCES.registrations) {
    throw new PhiTableProviderError("resource-not-found", `Unknown tax rates resource "${resourceKey}".`);
  }
  const resolved = await resolvePhiTaxesRatesProfile(query, signal);
  if (!resolved) return { rows: [] };
  const { profile, defaulted } = resolved;
  const resolvedQuery = defaulted ? { resolvedQuery: { filters: { profile } } } : {};
  if (resourceKey === RESOURCES.rates) {
    const params = buildPhiTaxesRatesParams(query).toString();
    const payload = await readPhiTaxesJson(`${phiTaxesProfilePath(profile)}/rates${params ? `?${params}` : ""}`, "The tax rates", signal);
    const rows = readPhiTaxesList(payload, "rows", "The tax rates").map((rate) => toPhiTaxesRateRow(rate, profile));
    for (const row of rows) rowsById.set(`rate:${String(row.id)}`, row);
    return { rows, ...resolvedQuery };
  }
  const payload = await readPhiTaxesJson(`${phiTaxesProfilePath(profile)}/registrations`, "The tax registrations", signal);
  const today = readPhiTaxesToday(request.timeZone);
  const rows = readPhiTaxesList(payload, "registrations", "The tax registrations")
    .map((registration) => toPhiTaxesRegistrationRow(registration, profile, today));
  for (const row of rows) rowsById.set(`registration:${String(row.id)}`, row);
  return { rows, ...resolvedQuery };
}

/**
 * The proposal to change a row opens on its values and not on its day: the day the change applies from is
 * the one the person picks, and the row's own first day would only stand in its way.
 */
export function toPhiTaxesRateChangeRecord(row: Record<string, unknown>) {
  return {
    id: row.id,
    profile: row.profile,
    rateId: row.rateId,
    summary: row.summary,
    taxability: row.taxability,
    rate: row.rate,
    jurisdiction: row.jurisdiction,
    label: row.label,
    flags: row.flags,
  };
}

/** The row a dialog opens on: the one the Table answered last under that id. */
async function readRateRecord({ resourceKey, rowIdentity }: PhiTableProviderRecordRequest) {
  const prefix = resourceKey === RESOURCES.rates || resourceKey === RESOURCES.rateChange
    ? "rate"
    : resourceKey === RESOURCES.registrations ? "registration" : null;
  const row = prefix && typeof rowIdentity === "string" ? rowsById.get(`${prefix}:${rowIdentity}`) : undefined;
  if (!row) throw new PhiTableProviderError("record-not-found", `No ${resourceKey} row ${String(rowIdentity)} was listed.`);
  return resourceKey === RESOURCES.rateChange ? toPhiTaxesRateChangeRecord(row) : row;
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.rates)?.resources ?? [];

export const PHI_TAXES_RATES_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.rates,
  resources,
  query: queryRates,
  readRecord: readRateRecord,
};

export const PhiTaxesRatesTableProviderClient = createPhiTableProviderClient(PHI_TAXES_RATES_TABLE_PROVIDER_REGISTRATION);
