"use client";

import { formatPhiTranslation } from "../../../../helpers/translation-format";
import { readPhiTableStringFilter, readPhiTableParamText } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableProviderRecordRequest,
} from "../../../../types/table-widget";
import { isPhiRecord } from "../../../../helpers/is-record";
import { PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_TAXES_PARAM_KEYS, PHI_TAXES_RESOURCE_KEYS as RESOURCES, PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { describePhiTaxesRate } from "./rates-table";
import {
  buildPhiTaxesPageParams,
  PHI_TAXES_API_PATH,
  phiTaxesProfilePath,
  readPhiTaxesCursor,
  readPhiTaxesJson,
  readPhiTaxesList,
  readPhiTaxesText,
  resolvePhiTaxesRatesProfile,
  writePhiTaxesJson,
} from "./shared";

/** The changes this Provider answered, by id: Confirm on another day and Reject open on the row. */
const changesById = new Map<string, Record<string, unknown>>();

/** Who proposed or decided, beside the kind of actor: a person's id, a source's key, nothing for the operator. */
function actorDetail(kind: unknown, userId: unknown, sourceKey: unknown) {
  if (kind === "user" && typeof userId === "number") return `#${userId}`;
  if (kind === "source" && typeof sourceKey === "string") return sourceKey;
  return null;
}

/**
 * One change as the log reads it: what it proposes in one line -- the new row of an `open` or a
 * `replace`, the row a `close` ends -- who proposed and decided it and when, and whether it waits for a
 * decision.
 */
export function toPhiTaxesChangeRow(change: Record<string, unknown>): Record<string, unknown> {
  const proposal = isPhiRecord(change.proposal) ? change.proposal : null;
  return {
    id: change.id,
    profile: change.profileKey,
    kind: change.kind,
    state: change.state,
    rateId: readPhiTaxesText(change.rateId),
    summary: proposal ? describePhiTaxesRate(proposal) : readPhiTaxesText(change.rateId),
    effectiveOn: change.effectiveOn,
    proposedBy: change.proposedBy,
    proposer: actorDetail(change.proposedBy, change.proposedByUserId, change.sourceKey),
    proposedAt: change.proposedAt,
    decidedBy: readPhiTaxesText(change.decidedBy),
    decider: actorDetail(change.decidedBy, change.decidedByUserId, null),
    decidedAt: readPhiTaxesText(change.decidedAt),
    reason: readPhiTaxesText(change.reason),
    proposed: change.state === "proposed",
  };
}

async function queryChanges(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const { resourceKey, query, signal } = request;
  if (resourceKey !== RESOURCES.changes) {
    throw new PhiTableProviderError("resource-not-found", `Unknown tax changes resource "${resourceKey}".`);
  }
  const resolved = await resolvePhiTaxesRatesProfile(query);
  if (!resolved) return { rows: [], nextCursor: null };
  const params = buildPhiTaxesPageParams(query);
  const state = readPhiTableStringFilter(query, "state");
  if (state) params.set("state", state);
  const payload = await readPhiTaxesJson(`${phiTaxesProfilePath(resolved.profile)}/changes?${params}`, "The tax rate changes", signal);
  const rows = readPhiTaxesList(payload, "changes", "The tax rate changes").map(toPhiTaxesChangeRow);
  for (const row of rows) changesById.set(String(row.id), row);
  return {
    rows,
    nextCursor: readPhiTaxesCursor(payload),
    ...(resolved.defaulted ? { resolvedQuery: { filters: { profile: resolved.profile } } } : {}),
  };
}

async function readChangeRecord({ resourceKey, rowIdentity }: PhiTableProviderRecordRequest) {
  const row = resourceKey === RESOURCES.changes && typeof rowIdentity === "string" ? changesById.get(rowIdentity) : undefined;
  if (!row) throw new PhiTableProviderError("record-not-found", `No tax rate change ${String(rowIdentity)} was listed.`);
  return row;
}

/**
 * Confirm, as proposed: Core applies the change and answers how many sales were recorded at the old row
 * since its day, which the reader is told -- correcting them is the accountant's decision. Confirming on
 * another day is the Form's.
 */
async function mutateChanges(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  if (request.resourceKey !== RESOURCES.changes || request.kind !== "action" || request.actionKey !== "confirm") {
    throw new PhiTableProviderError("mutation-not-supported", "A change is confirmed here; the rest is the Forms'.");
  }
  const id = typeof request.rowIdentity === "string" ? request.rowIdentity : "";
  if (!id) throw new PhiTableProviderError("invalid-action-value", "Confirm acts on one change.");
  const answer = await writePhiTaxesJson(`${PHI_TAXES_API_PATH}/changes/${encodeURIComponent(id)}/confirm`, "Confirming the change", {
    body: {},
    signal: request.signal,
  });
  const recordedSince = typeof answer.recordedSince === "number" ? answer.recordedSince : 0;
  const message = recordedSince > 0
    ? formatPhiTranslation(readPhiTableParamText(request.params, PHI_TAXES_PARAM_KEYS.recordedSinceText,
      "Confirmed. Sales recorded at the old row since that day: %1. Correcting any is the accountant's decision."), [recordedSince])
    : readPhiTableParamText(request.params, PHI_TAXES_PARAM_KEYS.confirmedText, "Confirmed.");
  return { status: "accepted", invalidation: "view", message };
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.changes)?.resources ?? [];

export const PHI_TAXES_CHANGES_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.changes,
  resources,
  query: queryChanges,
  readRecord: readChangeRecord,
  mutate: mutateChanges,
};

export const PhiTaxesChangesTableProviderClient = createPhiTableProviderClient(PHI_TAXES_CHANGES_TABLE_PROVIDER_REGISTRATION);
