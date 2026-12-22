"use client";

import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { isPhiRecord } from "../../../../helpers/is-record";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableProviderRecordRequest,
} from "../../../../types/table-widget";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import { requestPhiJson } from "../../../../helpers/client-json-request";
import { forgetPhiSharedReads } from "../../../../helpers/shared-pending-read";
import { createPhiTableProviderRequestInit } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { readPhiTableProviderResponse } from "../../../../components/widgets/client/shared/phi-table-provider-response";
import { PHI_AUTH_TABLE_PARAM_KEYS, readPhiAuthTableParamText } from "../table-params";

const PASSKEYS_PATH = "/api/auth/account/passkeys";
const FACTORS_PATH = "/api/auth/account/factors";
const RESPONSE_OPTIONS = { subject: "Passkey" };

/** Core's `PHI_PASSKEY_FLAGS`: what a passkey says about itself, and whether its host is still the Site's. */
const PASSKEY_FLAGS = { backedUp: 2, otherDomain: 4 } as const;

function readText(value: unknown) {
  return typeof value === "string" && value ? value : null;
}

/** A passkey as Core lists it (`PasskeyView`), as the Table's row. */
function toRow(passkey: Record<string, unknown>) {
  const flags = typeof passkey.flags === "number" ? passkey.flags : 0;
  return {
    id: String(passkey.id),
    label: readText(passkey.label),
    storage: flags & PASSKEY_FLAGS.backedUp ? "synced" : "device",
    usability: flags & PASSKEY_FLAGS.otherDomain ? "other-domain" : null,
    createdAt: readText(passkey.createdAt),
    lastUsedAt: readText(passkey.lastUsedAt),
  };
}

async function readPasskeys(signal: AbortSignal) {
  const result = await readPhiTableProviderResponse<{ passkeys?: unknown }>(
    await fetch(PASSKEYS_PATH, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  );
  return (Array.isArray(result?.passkeys) ? result.passkeys : [])
    .filter((row): row is Record<string, unknown> => isPhiRecord(row) && typeof row.id === "string")
    .map(toRow);
}

async function queryPasskeys({ resourceKey, signal }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (resourceKey !== "passkeys") {
    throw new PhiTableProviderError("resource-not-found", `Unknown Auth resource "${resourceKey}".`);
  }
  const rows = await readPasskeys(signal);
  return { rows, total: rows.length };
}

/** The rename dialog's record: the passkey's id, which its Form's path takes, and its name. */
async function readPasskeyRecord({ resourceKey, rowIdentity, signal }: PhiTableProviderRecordRequest) {
  if (resourceKey !== "passkeys") {
    throw new PhiTableProviderError("resource-not-found", `Unknown Auth resource "${resourceKey}".`);
  }
  const row = (await readPasskeys(signal)).find((entry) => entry.id === String(rowIdentity));
  if (!row) throw new PhiTableProviderError("record-not-found", "This passkey is no longer listed.");
  return { id: row.id, label: row.label ?? "" };
}

/*
 * A removal is the account's factor route, which Core keeps for authenticator apps and passkeys alike. It
 * refuses the last second factor a Site requires and the last way into an account (`409` with a `code`);
 * those are said in the reader's words, handed over by the Page.
 */
async function removePasskey(request: PhiTableProviderMutationRequest, passkeyId: string): Promise<PhiTableProviderMutationResult> {
  const reply = await requestPhiJson<{ code?: unknown; error?: unknown }>(
    `${FACTORS_PATH}/${encodeURIComponent(passkeyId)}`,
    { method: "DELETE", csrf: true, signal: request.signal },
  );
  if (reply.ok) {
    forgetPhiSharedReads();
    return { status: "accepted", invalidation: "view" };
  }
  const code = typeof reply.payload?.code === "string" ? reply.payload.code : "";
  const message = code === "last_required_factor"
    ? readPhiAuthTableParamText(request.params, PHI_AUTH_TABLE_PARAM_KEYS.lastRequiredFactorText, "The site requires a second factor, and this is your last one.")
    : code === "last_sign_in_method"
      ? readPhiAuthTableParamText(request.params, PHI_AUTH_TABLE_PARAM_KEYS.lastSignInMethodText, "This passkey is the last way to sign in to your account.")
      : readPhiAuthTableParamText(request.params, PHI_AUTH_TABLE_PARAM_KEYS.removeFailedText, "The passkey could not be removed.");
  return { status: "rejected", invalidation: "none", errorCode: code || "request-failed", message };
}

async function mutatePasskeys(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  if (request.resourceKey !== "passkeys" || request.kind !== "action") {
    throw new PhiTableProviderError("mutation-not-supported", "Passkeys do not support this Table mutation.");
  }
  if (request.actionKey === "refresh") {
    return { status: "accepted", invalidation: "view" };
  }
  const passkeyId = "rowIdentity" in request && typeof request.rowIdentity === "string" ? request.rowIdentity.trim() : "";
  if (request.actionKey !== "delete" || !passkeyId) {
    throw new PhiTableProviderError("action-not-supported", `Unsupported passkey action "${request.actionKey}".`);
  }
  return removePasskey(request, passkeyId);
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.passkeys)?.resources ?? [];

export const PhiAuthPasskeysTableProviderClient = createPhiTableProviderClient({
  key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.passkeys,
  resources,
  query: queryPasskeys,
  readRecord: readPasskeyRecord,
  mutate: mutatePasskeys,
});
