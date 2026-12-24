"use client";

import type { PhiMemberTokenListAnswer, PhiMemberTokenView } from "@phis/contracts/member-token";
import { PhiMemberTokenFlag } from "@phis/contracts/member-token";

import { requestPhiJson, readPhiJsonError } from "../../../../helpers/client-json-request";
import { fetchPhiSharedRead, forgetPhiSharedReads } from "../../../../helpers/shared-pending-read";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
} from "../../../../types/table-widget";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import { readPhiTableProviderResponse } from "../../../../components/widgets/client/shared/phi-table-provider-response";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { readPhiAuthMemberTokenScopeKeys } from "../member-tokens/scopes";

const TOKENS_PATH = "/api/auth/account/tokens";
const RESPONSE_OPTIONS = { subject: "Access token" };

function toRow(token: PhiMemberTokenView) {
  return {
    id: token.id,
    label: token.label,
    scopes: readPhiAuthMemberTokenScopeKeys(token.scopeFlags),
    createdAt: token.createdAt,
    expiresAt: token.expiresAt,
    lastUsedAt: token.lastUsedAt,
    lastUsedAddress: token.lastUsedAddress,
    // Made by the server's operator for this account, without its second factor.
    operatorIssued: token.flags & PhiMemberTokenFlag.OperatorIssued ? "operator" : null,
  };
}

async function queryTokens({ resourceKey, signal }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (resourceKey !== "member-tokens") {
    throw new PhiTableProviderError("resource-not-found", `Unknown Auth resource "${resourceKey}".`);
  }
  const result = await readPhiTableProviderResponse<PhiMemberTokenListAnswer>(
    await fetchPhiSharedRead(TOKENS_PATH, signal),
    RESPONSE_OPTIONS,
  );
  const rows = (result?.tokens ?? []).map(toRow);
  return { rows, total: rows.length };
}

async function mutateTokens(request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> {
  if (request.resourceKey !== "member-tokens" || request.kind !== "action") {
    throw new PhiTableProviderError("mutation-not-supported", "Access tokens do not support this Table mutation.");
  }
  if (request.actionKey === "refresh") {
    forgetPhiSharedReads();
    return { status: "accepted", invalidation: "view" };
  }
  const id = "rowIdentity" in request && typeof request.rowIdentity === "string" ? request.rowIdentity.trim() : "";
  if (request.actionKey !== "revoke" || !id) {
    throw new PhiTableProviderError("action-not-supported", `Unsupported access token action "${request.actionKey}".`);
  }
  const reply = await requestPhiJson(`${TOKENS_PATH}?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
    csrf: true,
    signal: request.signal,
  });
  forgetPhiSharedReads();
  if (reply.ok) return { status: "accepted", invalidation: "view" };
  return {
    status: "rejected",
    invalidation: "view",
    errorCode: "request-failed",
    message: readPhiJsonError(reply.payload, "The token could not be revoked."),
  };
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.memberTokens)?.resources ?? [];

export const PhiAuthMemberTokensTableProviderClient = createPhiTableProviderClient({
  key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.memberTokens,
  resources,
  query: queryTokens,
  mutate: mutateTokens,
});
