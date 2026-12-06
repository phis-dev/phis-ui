"use client";

import { PhisTaxRateSourceFeatureFlag } from "@phis/contracts/taxes";
import { formatPhiTranslation } from "../../../../helpers/translation-format";
import { isPhiRecord } from "../../../../helpers/is-record";
import { requestPhiJson } from "../../../../helpers/client-json-request";
import { movePhiTableBindingRows } from "../../../../helpers/table-binding";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableProviderRecordRequest,
} from "../../../../types/table-widget";
import { PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_TAXES_PARAM_KEYS, PHI_TAXES_RESOURCE_KEYS as RESOURCES, PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { describePhiTaxesRate } from "./rates-table";
import {
  PHI_TAXES_API_PATH,
  readPhiTaxesJson,
  readPhiTaxesList,
  readPhiTaxesParamText,
  readPhiTaxesRefusal,
  readPhiTaxesText,
} from "./shared";

/** The Settings route the order is written to (Admin only); Accounting reads it from the sources. */
const ORDER_PATH = "/api/site/settings/taxes/sources/order";
const SCHEDULE_RECORD_ID = "schedule";

type Source = {
  key: string;
  position: number;
  providerKey: string;
  providerAddonId: string;
  probe: Record<string, unknown> | null;
  probedAt: string | null;
};

/** The presets the sources named, by row id: a preset is asked of its source by both keys. */
const presetsById = new Map<string, { source: string; preset: string }>();
/** The order as the Settings Table read it last: a move is placed among these. */
let lastOrder: Record<string, unknown>[] = [];

function readSources(payload: Record<string, unknown>): Source[] {
  return readPhiTaxesList(payload, "sources", "The rate sources").flatMap((source) =>
    typeof source.key === "string"
      ? [{
        key: source.key,
        position: typeof source.position === "number" ? source.position : 0,
        providerKey: typeof source.providerKey === "string" ? source.providerKey : "",
        providerAddonId: typeof source.providerAddonId === "string" ? source.providerAddonId : "",
        probe: isPhiRecord(source.probe) ? source.probe : null,
        probedAt: readPhiTaxesText(source.probedAt),
      }]
      : [])
    .sort((left, right) => left.position - right.position);
}

const listOf = (value: unknown) => (Array.isArray(value) ? value.filter(isPhiRecord) : []);

/** The countries a source covers, as its probe declared them. */
const coveredCountries = (source: Source) =>
  listOf(source.probe?.coverage).flatMap((entry) => (typeof entry.country === "string" ? [entry.country] : []));

/** One source as the Accounting Table reads it: its place, what it covers, its presets and its two bits. */
export function toPhiTaxesSourceRow(source: Source): Record<string, unknown> {
  const flags = typeof source.probe?.flags === "number" ? source.probe.flags : 0;
  return {
    key: source.key,
    position: source.position + 1,
    providerKey: source.providerKey,
    providerAddonId: source.providerAddonId,
    countries: coveredCountries(source),
    presets: listOf(source.probe?.presets).flatMap((preset) => (typeof preset.key === "string" ? [preset.key] : [])),
    marks: [
      ...((flags & PhisTaxRateSourceFeatureFlag.LooksAhead) !== 0 ? ["looks-ahead"] : []),
      ...((flags & PhisTaxRateSourceFeatureFlag.Billed) !== 0 ? ["billed"] : []),
    ],
    accountIdentity: readPhiTaxesText(source.probe?.accountIdentity),
    probedAt: source.probedAt,
  };
}

/** Every preset every source offers, one row each, in the sources' order. */
export function toPhiTaxesPresetRows(sources: readonly Source[]): Record<string, unknown>[] {
  return sources.flatMap((source) => listOf(source.probe?.presets).flatMap((preset) => {
    if (typeof preset.key !== "string") return [];
    const id = `${source.key}:${preset.key}`;
    presetsById.set(id, { source: source.key, preset: preset.key });
    return [{
      id,
      source: source.key,
      preset: preset.key,
      label: readPhiTaxesText(preset.label) ?? preset.key,
      asOf: readPhiTaxesText(preset.asOf),
      countries: Array.isArray(preset.countries) ? preset.countries.filter((entry) => typeof entry === "string") : [],
    }];
  }));
}

/** The schedule in the footer's words: how many days apart, and when the sources were asked last. */
function describeSchedule(schedule: unknown, request: PhiTableProviderQueryRequest) {
  const record = isPhiRecord(schedule) ? schedule : {};
  const everyDays = typeof record.everyDays === "number" ? record.everyDays : null;
  const lastRunAt = readPhiTaxesText(record.lastRunAt);
  const last = lastRunAt
    ? new Intl.DateTimeFormat(request.locale, { timeZone: request.timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(lastRunAt))
    : readPhiTaxesParamText(request.params, PHI_TAXES_PARAM_KEYS.neverAskedText, "not asked yet");
  return formatPhiTranslation(
    readPhiTaxesParamText(request.params, PHI_TAXES_PARAM_KEYS.everyDaysText, "asked every %1 days, last %2"),
    [everyDays ?? "?", last],
  );
}

async function loadSources(signal?: AbortSignal) {
  return await readPhiTaxesJson(`${PHI_TAXES_API_PATH}/sources`, "The rate sources", signal);
}

async function querySources(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const payload = await loadSources(request.signal);
  const sources = readSources(payload);
  if (request.resourceKey === RESOURCES.sources) {
    return {
      rows: sources.map(toPhiTaxesSourceRow),
      summary: { schedule: describeSchedule(payload.schedule, request) },
    };
  }
  if (request.resourceKey === RESOURCES.presets) return { rows: toPhiTaxesPresetRows(sources) };
  if (request.resourceKey === RESOURCES.order) {
    lastOrder = sources.map((source) => ({
      key: source.key,
      position: source.position + 1,
      providerKey: source.providerKey,
      providerAddonId: source.providerAddonId,
      countries: coveredCountries(source),
    }));
    return { rows: lastOrder };
  }
  throw new PhiTableProviderError("resource-not-found", `Unknown rate sources resource "${request.resourceKey}".`);
}

/** A preset's rows, one line each, as an import would write them. */
function describePresetRows(rows: readonly Record<string, unknown>[]) {
  return rows.map((row) => `${describePhiTaxesRate(row)} · ${String(row.validFrom)}`).join("\n");
}

/**
 * A preset's record (`GET .../sources/:key/presets/:preset`, asked of the source now, nothing written):
 * what the preview shows and what the import Form opens on. The schedule's record is the Settings Form's.
 */
async function readSourcesRecord({ resourceKey, rowIdentity, signal }: PhiTableProviderRecordRequest) {
  if (resourceKey === RESOURCES.schedule) {
    const schedule = (await loadSources(signal)).schedule;
    const everyDays = isPhiRecord(schedule) ? schedule.everyDays : null;
    if (typeof everyDays !== "number") throw new PhiTableProviderError("invalid-response", "The schedule is not in the shape Core states.");
    return { id: SCHEDULE_RECORD_ID, everyDays };
  }
  const named = resourceKey === RESOURCES.presets && typeof rowIdentity === "string" ? presetsById.get(rowIdentity) : undefined;
  if (!named) throw new PhiTableProviderError("record-not-found", `No preset ${String(rowIdentity)} was listed.`);
  const payload = await readPhiTaxesJson(
    `${PHI_TAXES_API_PATH}/sources/${encodeURIComponent(named.source)}/presets/${encodeURIComponent(named.preset)}`,
    "The preset",
    signal,
  );
  const preset = isPhiRecord(payload.preset) ? payload.preset : null;
  if (!preset) throw new PhiTableProviderError("invalid-response", "The preset is not in the shape Core states.");
  const rows = listOf(preset.rows);
  return {
    id: rowIdentity,
    source: named.source,
    preset: named.preset,
    label: readPhiTaxesText(preset.label) ?? named.preset,
    asOf: readPhiTaxesText(preset.asOf),
    countries: Array.isArray(preset.countries) ? preset.countries.filter((entry) => typeof entry === "string") : [],
    rows: describePresetRows(rows),
    rowCount: rows.length,
  };
}

/** Check now: Core asks the sources at once; at most once in 10 minutes per Site, counted from any run. */
async function checkNow(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  const reply = await requestPhiJson(`${PHI_TAXES_API_PATH}/sources/sync`, { method: "POST", body: {}, signal: request.signal });
  if (reply.status === 429) {
    return {
      status: "rejected",
      invalidation: "none",
      errorCode: "rate_limited",
      message: readPhiTaxesParamText(request.params, PHI_TAXES_PARAM_KEYS.rateLimitedText,
        "The rate sources were asked less than 10 minutes ago."),
    };
  }
  if (!reply.ok) throw readPhiTaxesRefusal(reply, "Asking the rate sources");
  const result = isPhiRecord(reply.payload) && isPhiRecord(reply.payload.result) ? reply.payload.result : {};
  const count = (key: string) => (typeof result[key] === "number" ? result[key] : 0);
  return {
    status: "accepted",
    invalidation: "view",
    message: formatPhiTranslation(
      readPhiTaxesParamText(request.params, PHI_TAXES_PARAM_KEYS.syncResultText,
        "Checked: %1 rows confirmed, %2 changes proposed, %3 already pending, %4 without an answer."),
      [count("checked"), count("proposed"), count("pending"), count("silent")],
    ),
  };
}

/** A source dragged to its place: every key once, in the new order, is the order Core keeps. */
async function moveSource(request: PhiTableProviderMutationRequest & { kind: "row-move" }): Promise<PhiTableProviderMutationResult> {
  const keys = movePhiTableBindingRows(lastOrder, "key", request).map((row) => String(row.key));
  const reply = await requestPhiJson(ORDER_PATH, { method: "PUT", body: { keys }, signal: request.signal });
  if (!reply.ok) throw readPhiTaxesRefusal(reply, "Ordering the rate sources");
  return { status: "accepted", invalidation: "view" };
}

async function mutateSources(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  if (request.resourceKey === RESOURCES.sources && request.kind === "action" && request.actionKey === "sync") return await checkNow(request);
  if (request.resourceKey === RESOURCES.order && request.kind === "row-move") return await moveSource(request);
  throw new PhiTableProviderError("mutation-not-supported", "Rate sources are asked and ordered here; Core keeps the rest.");
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.sources)?.resources ?? [];

export const PHI_TAXES_SOURCES_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.sources,
  resources,
  query: querySources,
  readRecord: readSourcesRecord,
  mutate: mutateSources,
};

export const PhiTaxesSourcesTableProviderClient = createPhiTableProviderClient(PHI_TAXES_SOURCES_TABLE_PROVIDER_REGISTRATION);
