"use client";

import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { isPhiRecord } from "../../../../helpers/is-record";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
} from "../../../../types/table-widget";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { readPhiTableProviderResponse } from "../../../../components/widgets/client/shared/phi-table-provider-response";

const SECURITY_PATH = "/api/auth/account/security";
const RESPONSE_OPTIONS = { subject: "Linked login provider" };

function readText(value: unknown) {
  return typeof value === "string" && value ? value : null;
}

/**
 * The external identities linked to the signed-in account, read from the same account answer the
 * sessions are (`GET /api/auth/account/security`). Read only: Core has no unlink for an account itself.
 */
async function queryIdentities({
  resourceKey,
  signal,
}: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (resourceKey !== "identities") {
    throw new PhiTableProviderError("resource-not-found", `Unknown Auth resource "${resourceKey}".`);
  }
  const result = await readPhiTableProviderResponse<{ identities?: unknown }>(
    await fetch(SECURITY_PATH, {
      cache: "no-store",
      credentials: "include",
      headers: { accept: "application/json" },
      signal,
    }),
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

async function mutateIdentities(request: PhiTableProviderMutationRequest) {
  if (request.resourceKey === "identities" && request.kind === "action" && request.actionKey === "refresh") {
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  throw new PhiTableProviderError("mutation-not-supported", "Linked login providers do not support this Table mutation.");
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
