"use client";

import { isPhiRecord } from "../../../../helpers/is-record";
import { readPhiTableStringFilter } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableQuery,
} from "../../../../types/table-widget";
import { PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_TAXES_RESOURCE_KEYS as RESOURCES, PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { PHI_TAXES_API_PATH, readPhiTaxesJson, readPhiTaxesList, readPhiTaxesText, readPhiTaxesToday, toPhiTaxesMoney } from "./shared";

/**
 * The period a report covers: the one the filter names, else this month up to today in the Site's time
 * zone -- the Provider's default, reported back as the filter's value. Core needs both days.
 */
export function resolvePhiTaxesReportPeriod(query: PhiTableQuery, timeZone: string, now = new Date()) {
  const from = readPhiTableStringFilter(query, "from");
  const to = readPhiTableStringFilter(query, "to");
  if (from && to) return { from, to, defaulted: false };
  const today = readPhiTaxesToday(timeZone, now);
  return { from: from || `${today.slice(0, 8)}01`, to: to || today, defaulted: true };
}

/** The report's request; `format=csv` downloads the same rows. */
export function buildPhiTaxesReportParams(query: PhiTableQuery, timeZone: string, csv = false) {
  const { from, to } = resolvePhiTaxesReportPeriod(query, timeZone);
  const params = new URLSearchParams({ from, to });
  const profile = readPhiTableStringFilter(query, "profile");
  if (profile) params.set("profile", profile);
  if (csv) params.set("format", "csv");
  return params;
}

/** The Site's time zone as the last read was told it: a download has no request that carries it. */
let siteTimeZone = "UTC";

const pair = (value: unknown) => (isPhiRecord(value) ? value : {});

/** One report row: its sums as amounts in the currency of the sale, base and tax of sales, reversals and net. */
export function toPhiTaxesReportRow(row: Record<string, unknown>): Record<string, unknown> {
  const currency = typeof row.currency === "string" ? row.currency : "";
  const amounts = (key: "sales" | "reversals" | "net") => ({
    [`${key}Base`]: toPhiTaxesMoney(currency, pair(row[key]).baseMinor),
    [`${key}Tax`]: toPhiTaxesMoney(currency, pair(row[key]).taxMinor),
  });
  return {
    id: [row.profileKey, row.jurisdiction ?? "", row.rate ?? "", currency, row.taxability].join("|"),
    profile: row.profileKey,
    jurisdiction: readPhiTaxesText(row.jurisdiction),
    rate: readPhiTaxesText(row.rate),
    currency,
    taxability: row.taxability,
    ...amounts("sales"),
    ...amounts("reversals"),
    ...amounts("net"),
    lines: typeof row.lines === "number" ? row.lines : 0,
  };
}

async function queryReport(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (request.resourceKey !== RESOURCES.report) {
    throw new PhiTableProviderError("resource-not-found", `Unknown tax report resource "${request.resourceKey}".`);
  }
  siteTimeZone = request.timeZone;
  const period = resolvePhiTaxesReportPeriod(request.query, request.timeZone);
  const payload = await readPhiTaxesJson(
    `${PHI_TAXES_API_PATH}/report?${buildPhiTaxesReportParams(request.query, request.timeZone)}`,
    "The tax report",
    request.signal,
  );
  return {
    rows: readPhiTaxesList(payload, "rows", "The tax report").map(toPhiTaxesReportRow),
    ...(period.defaulted ? { resolvedQuery: { filters: { from: period.from, to: period.to } } } : {}),
  };
}

/**
 * Download CSV: the browser goes to Core's report of the same period and profile as `text/csv`, which Core
 * answers as an attachment, so the Page stays where it is. The Site's door forwards the session.
 */
async function mutateReport(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  if (request.resourceKey !== RESOURCES.report || request.kind !== "action" || request.actionKey !== "csv") {
    throw new PhiTableProviderError("mutation-not-supported", "The report is read and downloaded, never changed.");
  }
  window.location.assign(new URL(`${PHI_TAXES_API_PATH}/report?${buildPhiTaxesReportParams(request.query, siteTimeZone, true)}`, window.location.href));
  return { status: "accepted", invalidation: "none" };
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.report)?.resources ?? [];

export const PHI_TAXES_REPORT_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.report,
  resources,
  query: queryReport,
  mutate: mutateReport,
};

export const PhiTaxesReportTableProviderClient = createPhiTableProviderClient(PHI_TAXES_REPORT_TABLE_PROVIDER_REGISTRATION);
