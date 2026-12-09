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
import { fetchPhiCsrfToken } from "../../../../helpers/csrf-token";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { readPhiTableProviderResponse } from "../../../../components/widgets/client/shared/phi-table-provider-response";

const SECURITY_PATH = "/api/auth/account/security";
const SESSIONS_PATH = "/api/auth/account/sessions";
const RESPONSE_OPTIONS = { subject: "Session" };

type SessionsResponse = { sessions?: unknown; currentSessionId?: unknown };

function readText(value: unknown) {
  return typeof value === "string" && value ? value : null;
}

async function querySessions({
  resourceKey,
  signal,
}: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (resourceKey !== "sessions") {
    throw new PhiTableProviderError("resource-not-found", `Unknown Auth resource "${resourceKey}".`);
  }
  const result = await readPhiTableProviderResponse<SessionsResponse>(
    await fetch(SECURITY_PATH, {
      cache: "no-store",
      credentials: "include",
      headers: { accept: "application/json" },
      signal,
    }),
    RESPONSE_OPTIONS,
  );
  const currentSessionId = readText(result?.currentSessionId);
  const rows = (Array.isArray(result?.sessions) ? result.sessions : [])
    .filter((row): row is Record<string, unknown> => isPhiRecord(row) && !row.revokedAt && typeof row.id === "string")
    .map((row) => {
      const current = row.id === currentSessionId;
      return {
        id: row.id,
        userAgent: readText(row.userAgent),
        ipAddress: readText(row.ipAddress),
        createdAt: readText(row.createdAt),
        lastSeenAt: readText(row.lastSeenAt),
        // Core refuses to end the session the request is made from (use logout), so the row says so.
        current: current ? "current" : null,
        revocable: !current,
      };
    });
  return { rows, total: rows.length };
}

async function mutateSession(request: PhiTableProviderMutationRequest) {
  if (request.resourceKey !== "sessions" || request.kind !== "action") {
    throw new PhiTableProviderError("mutation-not-supported", "Sessions do not support this Table mutation.");
  }
  if (request.actionKey === "refresh") {
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  const sessionId = "rowIdentity" in request && typeof request.rowIdentity === "string"
    ? request.rowIdentity.trim()
    : "";
  if (request.actionKey !== "revoke" || !sessionId) {
    throw new PhiTableProviderError("action-not-supported", `Unsupported session action "${request.actionKey}".`);
  }
  let csrfToken: string;
  try {
    csrfToken = await fetchPhiCsrfToken({ signal: request.signal });
  } catch {
    throw new PhiTableProviderError("request-failed", "Could not initialize the secure settings request.");
  }
  await readPhiTableProviderResponse(
    await fetch(`${SESSIONS_PATH}/${encodeURIComponent(sessionId)}`, {
      cache: "no-store",
      credentials: "include",
      method: "DELETE",
      headers: { accept: "application/json", "x-csrf-token": csrfToken },
      signal: request.signal,
    }),
    RESPONSE_OPTIONS,
  );
  return { status: "accepted" as const, invalidation: "view" as const };
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions)?.resources ?? [];

export const PhiAuthSessionsTableProviderClient = createPhiTableProviderClient({
  key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions,
  resources,
  query: querySessions,
  mutate: mutateSession,
});
