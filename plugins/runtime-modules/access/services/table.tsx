"use client";

import { isPhiRecord } from "../../../../helpers/is-record";
import { fetchPhiSharedRead, forgetPhiSharedReads } from "../../../../helpers/shared-pending-read";
import {
  createPhiTableProviderRequestInit,
  readPhiTableRows,
} from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { readPhiTableProviderResponse } from "../../../../components/widgets/client/shared/phi-table-provider-response";
import {
  createPhiTableProviderClient,
  type PhiTableProviderRegistration,
} from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderRecordRequest,
} from "../../../../types/table-widget";
import { PHI_ACCESS_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import {
  PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_ACCESS_TABLE_RESOURCE_KEYS as RESOURCES,
} from "../ids";

/** Core's Site Admin route for the recording, its settings and its sources (phis-server `/api/site/admin/access-records`). */
export const PHI_ACCESS_RECORDS_ADMIN_PATH = "/api/site/admin/access-records";
/** Core's Site Admin route for the Add-ons' grants (phis-server `/api/site/admin/access-log-grants`). */
export const PHI_ACCESS_GRANTS_ADMIN_PATH = "/api/site/admin/access-log-grants";

const RESPONSE_OPTIONS = { subject: "Visitor log" };
const SETTING_KEYS = ["sendIntervalSeconds", "retentionDays", "burstAddressPerMinute", "burstPrefixPerMinute"] as const;

function readStrings(value: unknown) {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function readCount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Core's times are epoch milliseconds; the Table's `datetime` reads an ISO string. */
function toIso(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? new Date(value).toISOString() : null;
}

/** The three checks that decide whether the Site records, as one row each. */
export function toPhiAccessStatusRows(overview: Record<string, unknown>) {
  const state = (value: unknown) => (value === true ? "yes" : "no");
  return [
    { id: "moduleActive", state: state(overview.moduleActive) },
    { id: "grant", state: state(overview.hasGrant) },
    { id: "recording", state: state(overview.recording) },
  ];
}

/** One source as the Table reads it. */
export function toPhiAccessSourceRow(row: Record<string, unknown>) {
  return {
    id: String(row.id ?? ""),
    origin: typeof row.origin === "string" ? row.origin : "",
    label: typeof row.label === "string" ? row.label : "",
    lastAt: toIso(row.lastAt),
    oldestTs: toIso(row.oldestTs),
    lagging: row.lagging === true,
    accepted: readCount(row.accepted),
    rejected: readCount(row.rejected),
    foreign: readCount(row.foreign),
    dropped: readCount(row.dropped),
  };
}

/** One Add-on as the Table reads it. */
export function toPhiAccessGrantRow(row: Record<string, unknown>) {
  return {
    addonId: typeof row.addonId === "string" ? row.addonId : "",
    fields: readStrings(row.fields),
    granted: readStrings(row.granted),
    effective: readStrings(row.effective),
    awaiting: readStrings(row.awaiting),
    grantedAt: typeof row.grantedAt === "string" ? row.grantedAt : null,
    grantedByUserId: typeof row.grantedByUserId === "number" ? row.grantedByUserId : null,
    holdsGrant: row.holdsGrant === true,
  };
}

/** The address of one Add-on's grant; the id is one segment, so its `@` and `/` are encoded. */
export function buildPhiAccessGrantPath(addonId: string) {
  return `${PHI_ACCESS_GRANTS_ADMIN_PATH}/${encodeURIComponent(addonId)}`;
}

async function readOverview(signal: AbortSignal | undefined) {
  const overview = await readPhiTableProviderResponse<Record<string, unknown>>(
    // The status and sources Tables and the settings Form ask together.
    await fetchPhiSharedRead(PHI_ACCESS_RECORDS_ADMIN_PATH, signal),
    RESPONSE_OPTIONS,
  );
  if (!isPhiRecord(overview)) {
    throw new PhiTableProviderError("invalid-response", "The visitor log answer is not in the shape Core states.");
  }
  return overview;
}

async function readGrants(signal: AbortSignal | undefined) {
  const answer = await readPhiTableProviderResponse<{ addons?: unknown }>(
    await fetch(PHI_ACCESS_GRANTS_ADMIN_PATH, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  );
  return readPhiTableRows(answer?.addons).map(toPhiAccessGrantRow);
}

async function queryAccess({ resourceKey, signal }: PhiTableProviderQueryRequest) {
  if (resourceKey === RESOURCES.status) {
    const rows = toPhiAccessStatusRows(await readOverview(signal));
    return { rows, total: rows.length };
  }
  if (resourceKey === RESOURCES.sources) {
    const rows = readPhiTableRows((await readOverview(signal)).sources).map(toPhiAccessSourceRow);
    return { rows, total: rows.length };
  }
  if (resourceKey === RESOURCES.grants) {
    const rows = await readGrants(signal);
    return { rows, total: rows.length };
  }
  throw new PhiTableProviderError("resource-not-found", `Unknown visitor log resource "${resourceKey}".`);
}

/**
 * The two records the Forms open on, read in the browser with the viewer's session so a refusal is the
 * Form's and not the Page's: the settings (no identity, one record) and one Add-on's grant (by its id), which
 * starts from what is in effect where the Add-on holds a grant, and from what it asks where it holds none.
 */
async function readAccessRecord({ resourceKey, rowIdentity, signal }: PhiTableProviderRecordRequest) {
  if (resourceKey === RESOURCES.settings && rowIdentity == null) {
    const settings = (await readOverview(signal)).settings;
    if (!isPhiRecord(settings) || SETTING_KEYS.some((key) => typeof settings[key] !== "number")) {
      throw new PhiTableProviderError("invalid-response", "The visitor log settings are not in the shape Core states.");
    }
    return { id: "settings", ...Object.fromEntries(SETTING_KEYS.map((key) => [key, settings[key]])) };
  }
  if (resourceKey === RESOURCES.grant && typeof rowIdentity === "string" && rowIdentity) {
    const grant = (await readGrants(signal)).find((row) => row.addonId === rowIdentity);
    if (!grant) throw new PhiTableProviderError("record-not-found", `No Add-on "${rowIdentity}" reads visitor records.`);
    return { addonId: grant.addonId, addon: grant.addonId, fields: grant.holdsGrant ? grant.effective : grant.fields };
  }
  throw new PhiTableProviderError("record-not-found", `Unknown visitor log record "${resourceKey}".`);
}

async function mutateAccess(request: PhiTableProviderMutationRequest) {
  if (request.kind === "action" && request.resourceKey === RESOURCES.grants && request.actionKey === "revoke") {
    const addonId = typeof request.rowIdentity === "string" ? request.rowIdentity : "";
    if (!addonId) throw new PhiTableProviderError("invalid-action-value", "An Add-on id is required.");
    await readPhiTableProviderResponse<unknown>(
      await fetch(buildPhiAccessGrantPath(addonId), { ...createPhiTableProviderRequestInit(request.signal), method: "DELETE" }),
      RESPONSE_OPTIONS,
    );
    forgetPhiSharedReads();
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  throw new PhiTableProviderError("mutation-not-supported", "This visitor log change is not offered.");
}

const resources = PHI_ACCESS_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS.table)?.resources ?? [];

export const PHI_ACCESS_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS.table,
  resources,
  query: queryAccess,
  readRecord: readAccessRecord,
  mutate: mutateAccess,
} satisfies PhiTableProviderRegistration;

export const PhiAccessTableProviderClient = createPhiTableProviderClient(PHI_ACCESS_TABLE_PROVIDER_REGISTRATION);
