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
import { formatPhiTranslation } from "../../../../helpers/translation-format";
import { PHI_AUTH_TABLE_PARAM_KEYS, readPhiAuthTableParamText } from "../table-params";

const SECURITY_PATH = "/api/auth/account/security";
const SESSIONS_PATH = "/api/auth/account/sessions";
const REVOKE_OTHERS_PATH = "/api/auth/account/sessions/revoke-others";
const RESPONSE_OPTIONS = { subject: "Session" };

type SessionsResponse = { sessions?: unknown; currentSessionId?: unknown };

function readText(value: unknown) {
  return typeof value === "string" && value ? value : null;
}

/*
 * The device as a person recognises it, "Firefox on macOS", from the short names Core reads out of the
 * User-Agent; one of the two where Core named only one, and the raw User-Agent only where it named
 * neither -- it is what there is to show then.
 */
function readDevice(row: Record<string, unknown>, params: Record<string, unknown> | undefined) {
  const browser = readText(row.browser);
  const os = readText(row.os);
  if (browser && os) {
    return formatPhiTranslation(readPhiAuthTableParamText(params, PHI_AUTH_TABLE_PARAM_KEYS.deviceTemplate, "%1 on %2"), [browser, os]);
  }
  return browser ?? os ?? readText(row.userAgent);
}

function readMethodKeys(value: unknown) {
  return Array.isArray(value) ? value.filter((key): key is string => typeof key === "string" && key.length > 0) : [];
}

async function querySessions({
  resourceKey,
  params,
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
        device: readDevice(row, params),
        // How it was signed in, in order: `["password", "totp"]`, `["passkey"]`, `["google"]`.
        authMethods: readMethodKeys(row.authMethodKeys),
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

async function readCsrfToken(signal: AbortSignal) {
  try {
    return await fetchPhiCsrfToken({ signal });
  } catch {
    throw new PhiTableProviderError("request-failed", "Could not initialize the secure settings request.");
  }
}

async function mutateSession(request: PhiTableProviderMutationRequest) {
  if (request.resourceKey !== "sessions" || request.kind !== "action") {
    throw new PhiTableProviderError("mutation-not-supported", "Sessions do not support this Table mutation.");
  }
  if (request.actionKey === "refresh") {
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  if (request.actionKey === "revokeOthers") {
    // Every other session of the account, at once; the one asking stays (Core: `{ revoked }`).
    const answer = await readPhiTableProviderResponse<{ revoked?: unknown }>(
      await fetch(REVOKE_OTHERS_PATH, {
        cache: "no-store",
        credentials: "include",
        method: "POST",
        headers: { accept: "application/json", "x-csrf-token": await readCsrfToken(request.signal) },
        signal: request.signal,
      }),
      RESPONSE_OPTIONS,
    );
    const revoked = typeof answer?.revoked === "number" ? answer.revoked : 0;
    return {
      status: "accepted" as const,
      invalidation: "view" as const,
      message: formatPhiTranslation(
        readPhiAuthTableParamText(request.params, PHI_AUTH_TABLE_PARAM_KEYS.revokedOthersText, "%1 other sessions signed out."),
        [revoked],
      ),
    };
  }
  const sessionId = "rowIdentity" in request && typeof request.rowIdentity === "string"
    ? request.rowIdentity.trim()
    : "";
  if (request.actionKey !== "revoke" || !sessionId) {
    throw new PhiTableProviderError("action-not-supported", `Unsupported session action "${request.actionKey}".`);
  }
  const csrfToken = await readCsrfToken(request.signal);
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
