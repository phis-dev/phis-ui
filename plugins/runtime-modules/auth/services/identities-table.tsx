"use client";

import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { isPhiRecord } from "../../../../helpers/is-record";
import { requestPhiJson } from "../../../../helpers/client-json-request";
import { fetchPhiSharedRead, forgetPhiSharedReads } from "../../../../helpers/shared-pending-read";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
} from "../../../../types/table-widget";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { readPhiTableProviderResponse } from "../../../../components/widgets/client/shared/phi-table-provider-response";
import { readPhiTableParamText } from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { PHI_AUTH_TABLE_PARAM_KEYS } from "../table-params";

const SECURITY_PATH = "/api/auth/account/security";
const IDENTITIES_PATH = "/api/auth/account/identities";
const RESPONSE_OPTIONS = { subject: "Linked login provider" };

function readText(value: unknown) {
  return typeof value === "string" && value ? value : null;
}

/**
 * The external identities linked to the signed-in account, read from the same account answer the
 * sessions are (`GET /api/auth/account/security`); each can be unlinked, which is not blocking: the next
 * sign-in with the provider links it again.
 */
async function queryIdentities({
  resourceKey,
  signal,
}: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (resourceKey !== "identities") {
    throw new PhiTableProviderError("resource-not-found", `Unknown Auth resource "${resourceKey}".`);
  }
  const result = await readPhiTableProviderResponse<{ identities?: unknown }>(
    await fetchPhiSharedRead(SECURITY_PATH, signal),
    RESPONSE_OPTIONS,
  );
  const rows = (Array.isArray(result?.identities) ? result.identities : [])
    .filter((row): row is Record<string, unknown> => isPhiRecord(row) && (typeof row.id === "number" || typeof row.id === "string"))
    // Two accounts at one provider are two identities; the id tells them apart, the provider key does not.
    .map((row) => ({
      id: String(row.id),
      providerKey: readText(row.providerKey),
      issuer: readText(row.issuer),
      createdAt: readText(row.createdAt),
      lastUsedAt: readText(row.lastUsedAt),
    }));
  return { rows, total: rows.length };
}

async function mutateIdentities(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  if (request.resourceKey !== "identities" || request.kind !== "action") {
    throw new PhiTableProviderError("mutation-not-supported", "Linked login providers do not support this Table mutation.");
  }
  if (request.actionKey === "refresh") {
    forgetPhiSharedReads();
    return { status: "accepted", invalidation: "view" };
  }
  const identityId = "rowIdentity" in request && typeof request.rowIdentity === "string" ? request.rowIdentity.trim() : "";
  if (request.actionKey !== "unlink" || !identityId) {
    throw new PhiTableProviderError("action-not-supported", `Unsupported login provider action "${request.actionKey}".`);
  }
  const reply = await requestPhiJson<{ code?: unknown }>(`${IDENTITIES_PATH}/${encodeURIComponent(identityId)}`, {
    method: "DELETE",
    csrf: true,
    signal: request.signal,
  });
  forgetPhiSharedReads();
  if (reply.ok) return { status: "accepted", invalidation: "view" };
  const code = typeof reply.payload?.code === "string" ? reply.payload.code : "";
  // Already gone: the list says so.
  if (code === "identity_not_found") return { status: "accepted", invalidation: "view" };
  const message = code === "last_sign_in_method"
    ? readPhiTableParamText(
      request.params,
      PHI_AUTH_TABLE_PARAM_KEYS.unlinkLastSignInMethodText,
      "Without it this account could no longer sign in. Set a password or add a passkey first.",
    )
    : readPhiTableParamText(request.params, PHI_AUTH_TABLE_PARAM_KEYS.unlinkFailedText, "The login provider could not be unlinked.");
  return { status: "rejected", invalidation: "none", errorCode: code || "request-failed", message };
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.identities)?.resources ?? [];

export const PhiAuthIdentitiesTableProviderClient = createPhiTableProviderClient({
  key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.identities,
  resources,
  query: queryIdentities,
  mutate: mutateIdentities,
});
