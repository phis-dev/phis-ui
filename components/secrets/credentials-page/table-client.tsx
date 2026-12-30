"use client";

import type { PhisSecretInstanceInfo, PhisSecretKindViewV1 } from "@phis/contracts/addon";
import { PhisSecretKindViewFlag } from "@phis/contracts/addon";

import {
  deletePhiSecretInstance,
  listPhiSecretInstances,
  listPhiSecretKinds,
  readPhiSecretInstanceStatus,
} from "../secret-instance-api";
import { PHI_SECRET_INSTANCE_DEFAULT_LABELS, fillPhiSecretInstanceText } from "../secret-instance-labels";
import { createPhiTableProviderClient } from "../../widgets/client/shared/phi-table-provider";
import { readPhiTableStringFilter } from "../../widgets/client/shared/phi-table-provider-request";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
} from "../../../types/table-widget";
import type { PhiRuntimeDataProviderKey } from "../../../types/runtime-data-provider";
import { PHI_CREDENTIALS_TABLE_PARAM_KEYS, PHI_CREDENTIALS_TABLE_RESOURCE_KEY } from "./constants";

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
  const line = paramText(params, PHI_CREDENTIALS_TABLE_PARAM_KEYS.publicFieldText, "%1: %2");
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

/** A refused delete means something was bound after the row was read: ask what, to name it. */
async function describeBoundRefusal(id: string, params: Record<string, unknown> | undefined, signal: AbortSignal) {
  const instances = await listPhiSecretInstances({}, { signal }).catch(() => []);
  const boundLabel = instances.find((instance) => instance.id === id)?.boundLabel;
  return boundLabel
    ? fillPhiSecretInstanceText(
      paramText(params, PHI_CREDENTIALS_TABLE_PARAM_KEYS.deleteBoundText, PHI_SECRET_INSTANCE_DEFAULT_LABELS.errorConflictBound),
      boundLabel,
    )
    : PHI_SECRET_INSTANCE_DEFAULT_LABELS.errorConflict;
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
    const code = typeof (error as { code?: unknown }).code === "string" ? String((error as { code: string }).code) : "delete-failed";
    const message = code === "conflict"
      ? await describeBoundRefusal(request.rowIdentity, request.params, request.signal)
      : error instanceof Error ? error.message : "The credential could not be deleted.";
    // Bound or gone: the row no longer says what is so, and only an accepted result reads the list again.
    if (code === "conflict" || code === "not_found") return { status: "accepted", invalidation: "view", message };
    return { status: "rejected", invalidation: "none", errorCode: code, message };
  }
  return { status: "accepted", invalidation: "view" };
}

const clients = new Map<string, ReturnType<typeof createPhiTableProviderClient>>();

/**
 * The Table Provider Client of one Module's Credentials Page, under that Module's key. One component per
 * key: a loader asked twice answers the same component.
 */
export function createPhiCredentialsTableProviderClient(
  key: PhiRuntimeDataProviderKey,
  resources: Parameters<typeof createPhiTableProviderClient>[0]["resources"],
) {
  const known = clients.get(key);
  if (known) return known;
  const client = createPhiTableProviderClient({
    key,
    resources,
    query: queryRows,
    readRecord: async () => {
      throw new PhiTableProviderError("record-not-found", `The ${PHI_CREDENTIALS_TABLE_RESOURCE_KEY} table reads no single records.`);
    },
    mutate,
  });
  clients.set(key, client);
  return client;
}
