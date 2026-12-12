"use client";

import type { PhisSecretInstanceInfo, PhisSecretKindViewV1 } from "@phis/contracts/addon";
import { PhisSecretKindViewFlag } from "@phis/contracts/addon";

import {
  deletePhiSecretInstance,
  listPhiSecretInstances,
  listPhiSecretKinds,
  readPhiSecretInstanceStatus,
} from "../../../../components/secrets/secret-instance-api";
import { fillPhiSecretInstanceText } from "../../../../components/secrets/secret-instance-labels";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import { readPhiTableStringFilter } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
} from "../../../../types/table-widget";
import { PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import {
  PHI_ADMIN_CREDENTIALS_TABLE_PARAM_KEYS,
  PHI_ADMIN_CREDENTIALS_TABLE_RESOURCE_KEY,
  PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS,
} from "../ids";

function paramText(params: Record<string, unknown> | undefined, key: string, fallback: string) {
  const value = params?.[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}

/**
 * One instance as the Table reads it: Core's metadata, the kind's and Add-on's names, the Public fields as
 * one line, and what the row allows. Never a secret value -- Core sends none, and none is read.
 */
export function toPhiCredentialRow(
  instance: PhisSecretInstanceInfo,
  view: PhisSecretKindViewV1 | undefined,
  publicFieldText = "%1: %2",
): Record<string, unknown> {
  const status = readPhiSecretInstanceStatus(instance);
  const mayManage = view ? (view.flags & PhisSecretKindViewFlag.MayManage) !== 0 : false;
  const mayGrant = view ? (view.flags & PhisSecretKindViewFlag.MayGrant) !== 0 : false;
  const withdrawn = status === "withdrawn";
  return {
    id: instance.id,
    label: instance.label,
    kind: instance.kind,
    kindLabel: view?.kind.label ?? instance.kind,
    addonId: instance.ownerAddonId,
    addonName: view?.addonName ?? instance.ownerAddonId,
    status,
    version: instance.version,
    rotatedAt: instance.rotatedAt ?? instance.createdAt,
    lastReadAt: instance.lastReadAt,
    boundLabel: instance.boundLabel,
    sharedWith: [...instance.grantedTo],
    publicFields: Object.entries(instance.publicFields)
      .map(([name, value]) => fillPhiSecretInstanceText(publicFieldText, name, value))
      .join(", "),
    replaceDisabled: withdrawn || !mayManage,
    withdrawDisabled: withdrawn || !mayManage,
    // Core refuses it with 409 while bound; the row says so before it is asked.
    deleteDisabled: instance.boundLabel != null,
    shareDisabled: withdrawn || !mayGrant,
  };
}

async function queryRows({ query, params, signal, locale }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  let instances: PhisSecretInstanceInfo[];
  let kinds: PhisSecretKindViewV1[];
  try {
    [instances, kinds] = await Promise.all([
      listPhiSecretInstances({}, { signal }),
      listPhiSecretKinds({ locale }, { signal }),
    ]);
  } catch (error) {
    if (signal.aborted) throw error;
    throw new PhiTableProviderError("request-failed", error instanceof Error ? error.message : "The credentials could not be read.");
  }
  const line = paramText(params, PHI_ADMIN_CREDENTIALS_TABLE_PARAM_KEYS.publicFieldText, "%1: %2");
  const search = query.search?.trim().toLowerCase() ?? "";
  const status = readPhiTableStringFilter(query, "status");
  const rows = instances
    .map((instance) => toPhiCredentialRow(
      instance,
      kinds.find((view) => view.addonId === instance.ownerAddonId && view.kind.key === instance.kind),
      line,
    ))
    .filter((row) => (!status || status === "all" || row.status === status) &&
      (!search || [row.label, row.kindLabel, row.addonName, row.boundLabel]
        .some((text) => typeof text === "string" && text.toLowerCase().includes(search))));
  return { rows, total: rows.length };
}

async function mutate(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  if (request.kind !== "action" || request.actionKey !== "delete" || typeof request.rowIdentity !== "string") {
    throw new PhiTableProviderError("action-not-supported", "The credentials table deletes a credential and nothing else in place.");
  }
  try {
    await deletePhiSecretInstance(request.rowIdentity);
  } catch (error) {
    if (request.signal.aborted) throw error;
    // Core's refusal in a sentence for the person: 409 while something uses it, 403, 404.
    return {
      status: "rejected",
      invalidation: "view",
      errorCode: typeof (error as { code?: unknown }).code === "string" ? String((error as { code: string }).code) : "delete-failed",
      message: error instanceof Error ? error.message : paramText(request.params, PHI_ADMIN_CREDENTIALS_TABLE_PARAM_KEYS.deleteBoundText, "The credential could not be deleted."),
    };
  }
  return { status: "accepted", invalidation: "view" };
}

const resources = PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.credentials)?.resources ?? [];

export const PhiAdminCredentialsTableProviderClient = createPhiTableProviderClient({
  key: PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.credentials,
  resources,
  query: queryRows,
  readRecord: async () => {
    throw new PhiTableProviderError("record-not-found", `The ${PHI_ADMIN_CREDENTIALS_TABLE_RESOURCE_KEY} table reads no single records.`);
  },
  mutate,
});
