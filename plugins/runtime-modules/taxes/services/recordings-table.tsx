"use client";

import { formatPhiTranslation } from "../../../../helpers/translation-format";
import { readPhiTableStringFilter } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
} from "../../../../types/table-widget";
import { PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_TAXES_PARAM_KEYS, PHI_TAXES_RESOURCE_KEYS as RESOURCES, PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import {
  buildPhiTaxesPageParams,
  PHI_TAXES_API_PATH,
  readPhiTaxesCursor,
  readPhiTaxesJson,
  readPhiTaxesList,
  readPhiTaxesParamText,
  readPhiTaxesText,
  writePhiTaxesJson,
} from "./shared";

/** What each row's Retry names: the payment, and the refund or the capture (`null`). */
const targetsById = new Map<string, { paymentId: string; refundId: string | null }>();

/** One recording: a payment's capture (`refundId` `null`) or one of its refunds, the row's id both. */
export function toPhiTaxesRecordingRow(recording: Record<string, unknown>): Record<string, unknown> {
  const paymentId = typeof recording.paymentId === "string" ? recording.paymentId : "";
  const refundId = readPhiTaxesText(recording.refundId);
  const id = `${paymentId}:${refundId ?? ""}`;
  targetsById.set(id, { paymentId, refundId });
  return {
    id,
    paymentId,
    refundId,
    refund: refundId ?? "",
    consumerAddonId: readPhiTaxesText(recording.consumerAddonId),
    reference: readPhiTaxesText(recording.reference),
    state: recording.state,
    attempts: typeof recording.attempts === "number" ? recording.attempts : 0,
    lastError: readPhiTaxesText(recording.lastError),
    factAt: readPhiTaxesText(recording.factAt),
    createdAt: readPhiTaxesText(recording.createdAt),
    nextAttemptAt: readPhiTaxesText(recording.nextAttemptAt),
    failed: recording.state === "failed",
  };
}

async function queryRecordings(request: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (request.resourceKey !== RESOURCES.recordings) {
    throw new PhiTableProviderError("resource-not-found", `Unknown tax recordings resource "${request.resourceKey}".`);
  }
  const params = buildPhiTaxesPageParams(request.query);
  // Core answers the failed ones unless another state is named.
  const state = readPhiTableStringFilter(request.query, "state");
  if (state) params.set("state", state);
  const payload = await readPhiTaxesJson(`${PHI_TAXES_API_PATH}/recordings?${params}`, "The tax recordings", request.signal);
  return {
    rows: readPhiTaxesList(payload, "recordings", "The tax recordings").map(toPhiTaxesRecordingRow),
    nextCursor: readPhiTaxesCursor(payload),
  };
}

/**
 * Retry: the payment's given-up `tax` record task starts again from its first attempt, for the capture or
 * the one refund the row is, and Core records it at its next run, posted when it happened.
 */
async function mutateRecordings(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  if (request.resourceKey !== RESOURCES.recordings || request.kind !== "action" || request.actionKey !== "retry") {
    throw new PhiTableProviderError("mutation-not-supported", "A failed recording is retried; Core keeps the rest.");
  }
  const target = typeof request.rowIdentity === "string" ? targetsById.get(request.rowIdentity) : undefined;
  if (!target) throw new PhiTableProviderError("invalid-action-value", "Retry acts on one listed recording.");
  const answer = await writePhiTaxesJson(
    `${PHI_TAXES_API_PATH}/recordings/${encodeURIComponent(target.paymentId)}/retry`,
    "Retrying the recording",
    { body: { refundId: target.refundId }, signal: request.signal },
  );
  const retried = typeof answer.retried === "number" ? answer.retried : 1;
  return {
    status: "accepted",
    invalidation: "view",
    message: formatPhiTranslation(readPhiTaxesParamText(request.params, PHI_TAXES_PARAM_KEYS.retriedText, "Started again: %1 recordings."), [retried]),
  };
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.recordings)?.resources ?? [];

export const PHI_TAXES_RECORDINGS_TABLE_PROVIDER_REGISTRATION = {
  key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.recordings,
  resources,
  query: queryRecordings,
  mutate: mutateRecordings,
};

export const PhiTaxesRecordingsTableProviderClient = createPhiTableProviderClient(PHI_TAXES_RECORDINGS_TABLE_PROVIDER_REGISTRATION);
