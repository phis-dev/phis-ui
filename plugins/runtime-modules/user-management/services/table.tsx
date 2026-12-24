"use client";

import { isPhiRecord } from "../../../../helpers/is-record";
import { PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS, PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { readPhiAccountRefusalText, readPhiMemberIdentityRows, readPhiSiteMemberTokenRows } from "./account-rows";
import { readPhiJsonPayload } from "../../../../helpers/client-json-request";
import {
  createPhiTableProviderRequestInit,
  readPhiPositiveInteger,
  readPhiTableRows,
} from "../../../../components/widgets/client/shared/phi-table-provider-request";
import { buildPhiUserManagementUsersQueryParams } from "./users-query";
import { projectPhiUserManagementUserRow } from "./users-rows";
import { readPhiGrantWordsParam } from "../../ladder-grants";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableProviderRecordRequest,
} from "../../../../types/table-widget";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../../../../plugins/runtime-modules/user-management/data-providers";
import {
  readPhiTableProviderResponse,
  type ReadPhiTableProviderResponseOptions,
} from "../../../../components/widgets/client/shared/phi-table-provider-response";

const API_PATH = "/api/site/admin/users";
const IDENTITIES_PATH = `${API_PATH}/identities`;
const MEMBER_TOKENS_PATH = "/api/site/admin/member-tokens";

type ApiResponse = {
  rows?: unknown;
  user?: unknown;
  sessions?: unknown;
  total?: unknown;
  siteTotal?: unknown;
  enabled?: unknown;
  siteFlagTags?: unknown;
  error?: unknown;
};

const RESPONSE_OPTIONS: ReadPhiTableProviderResponseOptions = { subject: "User Management" };

async function loadUsers({
  query,
  params: tableParams,
  locale,
  signal,
}: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const words = readPhiGrantWordsParam(tableParams);
  const params = buildPhiUserManagementUsersQueryParams(query);
  // Core names its own ladders in the reader's language.
  params.set("locale", locale);
  const result = await readPhiTableProviderResponse<ApiResponse>(
    await fetch(`${API_PATH}?${params.toString()}`, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  );
  const rows = readPhiTableRows(result?.rows).map((row) => projectPhiUserManagementUserRow(row, words));
  if (typeof result?.siteTotal !== "number" || !Number.isFinite(result.siteTotal) || result.siteTotal < 0) {
    throw new PhiTableProviderError("invalid-response", "User Management site total is invalid.");
  }
  return {
    rows,
    total: typeof result?.total === "number" && Number.isFinite(result.total)
      ? result.total
      : rows.length,
    summary: {
      siteTotal: result.siteTotal,
    },
  };
}

async function loadUserSessions({
  query,
  signal,
}: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const userId = readPhiPositiveInteger(query.filters?.userId);
  if (!userId) {
    return { rows: [], total: 0 };
  }
  const params = new URLSearchParams({
    historyUserId: String(userId),
    limit: String(query.pageSize && query.pageSize > 0 ? query.pageSize : 25),
  });
  const result = await readPhiTableProviderResponse<ApiResponse>(
    await fetch(`${API_PATH}?${params.toString()}`, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  );
  const now = Date.now();
  const rows = readPhiTableRows(result?.sessions).map((row) => {
    const revokedAt = typeof row.revokedAt === "string" ? row.revokedAt : null;
    const expiresAt = typeof row.expiresAt === "string" ? row.expiresAt : null;
    return {
      ...row,
      status: revokedAt
        ? "revoked"
        : expiresAt && Date.parse(expiresAt) <= now
          ? "expired"
          : "active",
    };
  });
  return { rows, total: rows.length };
}

async function readUserRecord({ rowIdentity, signal }: PhiTableProviderRecordRequest) {
  const userId = readPhiPositiveInteger(rowIdentity);
  if (!userId) {
    throw new PhiTableProviderError("invalid-query", "User record reading requires a positive user id.");
  }
  const params = new URLSearchParams({ userId: String(userId) });
  const result = await readPhiTableProviderResponse<ApiResponse>(
    await fetch(`${API_PATH}?${params.toString()}`, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  );
  if (!isPhiRecord(result?.user)) {
    throw new PhiTableProviderError("invalid-response", "User record response is invalid.");
  }
  const user = result.user as Record<string, unknown>;
  return {
    ...user,
    userId: String(userId),
    roles: Array.isArray(user.roleTags) ? user.roleTags : [],
    changePassword: false,
  };
}

async function loadMemberTokens({ signal }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const rows = readPhiSiteMemberTokenRows(await readPhiTableProviderResponse<unknown>(
    await fetch(MEMBER_TOKENS_PATH, createPhiTableProviderRequestInit(signal)),
    RESPONSE_OPTIONS,
  ));
  if (!rows) throw new PhiTableProviderError("invalid-response", "Member token list is invalid.");
  return { rows, total: rows.length };
}

async function loadMemberIdentities({ query, params, signal }: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  const userId = readPhiPositiveInteger(query.filters?.userId);
  if (!userId) return { rows: [], total: 0 };
  const response = await fetch(`${IDENTITIES_PATH}?userId=${userId}`, createPhiTableProviderRequestInit(signal));
  if (!response.ok) {
    // An account that belongs to another Site too is refused already here (`account_shared`).
    const refused = readPhiAccountRefusalText(await readPhiJsonPayload(response.clone()), params);
    if (refused) throw new PhiTableProviderError("request-failed", refused);
  }
  const rows = readPhiMemberIdentityRows(await readPhiTableProviderResponse<unknown>(response, RESPONSE_OPTIONS));
  if (!rows) throw new PhiTableProviderError("invalid-response", "Sign-in provider list is invalid.");
  return { rows, total: rows.length };
}

/** Revoking a token and unlinking a provider: one DELETE each, a named refusal told in the Page's words. */
async function mutateMemberAccount(request: PhiTableProviderMutationRequest) {
  const { resourceKey } = request;
  if (request.kind !== "action") {
    throw new PhiTableProviderError("mutation-not-supported", "This Table takes actions only.");
  }
  if (request.actionKey === "refresh") return { status: "accepted" as const, invalidation: "view" as const };
  let url: string;
  if (resourceKey === PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.memberTokens && request.actionKey === "revoke") {
    url = `${MEMBER_TOKENS_PATH}?id=${encodeURIComponent(String(request.rowIdentity ?? ""))}`;
  } else if (resourceKey === PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.identities && request.actionKey === "unlink") {
    const userId = readPhiPositiveInteger(request.query.filters?.userId);
    const identityId = readPhiPositiveInteger(request.rowIdentity);
    if (!userId || !identityId) {
      throw new PhiTableProviderError("invalid-query", "Unlinking needs the person and the sign-in provider.");
    }
    url = `${IDENTITIES_PATH}?userId=${userId}&identityId=${identityId}`;
  } else {
    throw new PhiTableProviderError("action-not-supported", `Unsupported action "${request.actionKey}".`);
  }
  const response = await fetch(url, { ...createPhiTableProviderRequestInit(request.signal), method: "DELETE" });
  if (!response.ok) {
    const payload = await readPhiJsonPayload<{ code?: unknown }>(response.clone());
    // The token route answers its 404 without a code.
    const code = typeof payload?.code === "string"
      ? payload.code
      : resourceKey === PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.memberTokens && response.status === 404
        ? "token_not_found"
        : null;
    const refused = readPhiAccountRefusalText({ code }, request.params);
    // Gone already: accepted with the sentence, because only an accepted result reads the list again.
    if (refused && (code === "token_not_found" || code === "identity_not_found")) {
      return { status: "accepted" as const, invalidation: "view" as const, message: refused };
    }
    if (refused) return { status: "rejected" as const, invalidation: "none" as const, errorCode: code!, message: refused };
  }
  await readPhiTableProviderResponse<unknown>(response, RESPONSE_OPTIONS);
  return { status: "accepted" as const, invalidation: "view" as const };
}

async function queryUserManagementTable(request: PhiTableProviderQueryRequest) {
  if (request.resourceKey === "users") return loadUsers(request);
  if (request.resourceKey === "userSessions") return loadUserSessions(request);
  if (request.resourceKey === PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.memberTokens) return loadMemberTokens(request);
  if (request.resourceKey === PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.identities) return loadMemberIdentities(request);
  throw new PhiTableProviderError(
    "resource-not-found",
    `Unknown User Management resource "${request.resourceKey}".`,
  );
}

async function mutateUser(request: PhiTableProviderMutationRequest) {
  if (request.resourceKey === PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.memberTokens
    || request.resourceKey === PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.identities) {
    return mutateMemberAccount(request);
  }
  if (request.resourceKey !== "users") {
    throw new PhiTableProviderError("invalid-resource", "Invalid User Management resource action.");
  }
  const init: RequestInit = {
    cache: "no-store",
    credentials: "include",
    headers: { accept: "application/json" },
    signal: request.signal,
  };
  let url = API_PATH;
  if (request.kind === "field") {
    if (request.fieldKey !== "enabled" || typeof request.proposedValue !== "boolean") {
      throw new PhiTableProviderError("invalid-field-value", "Only the enabled field accepts boolean edits.");
    }
    url = `${API_PATH}?userId=${encodeURIComponent(String(request.rowIdentity))}`;
    init.method = "PATCH";
    init.headers = { ...init.headers, "content-type": "application/json" };
    init.body = JSON.stringify({ enabled: request.proposedValue });
  } else if (request.kind !== "action") {
    throw new PhiTableProviderError("mutation-not-supported", "User Management does not support this Table mutation.");
  } else if (request.actionKey === "create") {
    if (!isPhiRecord(request.actionValue)) {
      throw new PhiTableProviderError("invalid-action-value", "Create action requires user values.");
    }
    init.method = "POST";
    init.headers = { ...init.headers, "content-type": "application/json" };
    init.body = JSON.stringify(request.actionValue);
  } else if (request.actionKey === "update") {
    if (!isPhiRecord(request.actionValue)) {
      throw new PhiTableProviderError("invalid-action-value", "Update action requires user values.");
    }
    init.method = "PUT";
    init.headers = { ...init.headers, "content-type": "application/json" };
    init.body = JSON.stringify(request.actionValue);
  } else if (request.actionKey === "delete") {
    if (request.rowIdentity == null) {
      throw new PhiTableProviderError("invalid-action-value", "Delete action requires a user row.");
    }
    url = `${API_PATH}?userId=${encodeURIComponent(String(request.rowIdentity))}`;
    init.method = "DELETE";
  } else if (request.actionKey === "resetSecondFactor") {
    if (request.rowIdentity == null) {
      throw new PhiTableProviderError("invalid-action-value", "Resetting a second factor requires a user row.");
    }
    url = `${API_PATH}/second-factor?userId=${encodeURIComponent(String(request.rowIdentity))}`;
    init.method = "DELETE";
  } else if (request.actionKey !== "refresh") {
    throw new PhiTableProviderError("action-not-supported", `Unsupported User Management action "${request.actionKey}".`);
  }

  let result: ApiResponse | null = null;
  if (request.kind !== "action" || request.actionKey !== "refresh") {
    result = await readPhiTableProviderResponse<ApiResponse>(await fetch(url, init), RESPONSE_OPTIONS);
  }
  if (request.kind === "field") {
    if (
      typeof result?.enabled !== "boolean" ||
      !Array.isArray(result.siteFlagTags) ||
      !result.siteFlagTags.every((value) => typeof value === "string")
    ) {
      throw new PhiTableProviderError(
        "invalid-response",
        "User enabled-state response is invalid.",
      );
    }
    return {
      status: "accepted" as const,
      invalidation: "none" as const,
      canonicalValue: result.enabled,
      rowPatch: { siteFlagTags: result.siteFlagTags },
    };
  }
  return { status: "accepted" as const, invalidation: "view" as const };
}

// Its own descriptor by key: the list holds the Module's other Providers too, in no promised order.
const resources = PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table)?.resources ?? [];

export const PhiUserManagementTableProviderClient = createPhiTableProviderClient({
  key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table,
  resources,
  query: queryUserManagementTable,
  readRecord: readUserRecord,
  mutate: mutateUser,
});
