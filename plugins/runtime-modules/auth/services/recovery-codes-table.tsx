"use client";

import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { isPhiRecord } from "../../../../helpers/is-record";
import { fetchPhiSharedRead } from "../../../../helpers/shared-pending-read";
import {
  PhiTableProviderError,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
} from "../../../../types/table-widget";
import { createPhiTableProviderClient } from "../../../../components/widgets/client/shared/phi-table-provider";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { readPhiTableProviderResponse } from "../../../../components/widgets/client/shared/phi-table-provider-response";
import { PHI_AUTH_TABLE_PARAM_KEYS } from "../table-params";
import { formatPhiTranslation } from "../../../../helpers/translation-format";
import { readPhiTableParamText } from "../../../../components/widgets/client/shared/phi-table-provider-request";

const SECURITY_PATH = "/api/auth/account/security";
const RESPONSE_OPTIONS = { subject: "Recovery code" };

/** Core's factor types (`PHI_AUTH_FACTOR_TYPES`): a passkey, an authenticator app, the email code. */
const FACTOR_TYPES = { passkey: 1, totp: 2, emailCode: 4 } as const;

/** Three or fewer codes left is when the panel says to make a new set. */
const FEW_LEFT = 3;

type RecoveryCodeRow = { position: number; code: string; usedAt: string | null };

/**
 * Whether the account has a second factor its codes stand in for: a confirmed authenticator app, a
 * passkey or the email code. Core is the judge of a passkey of another host (its regeneration refuses one); the account
 * answer lists factors, not hosts.
 */
function hasSecondFactor(factors: unknown): boolean {
  return Array.isArray(factors) && factors.some((factor) => isPhiRecord(factor) && (
    factor.type === FACTOR_TYPES.passkey ||
    factor.type === FACTOR_TYPES.emailCode ||
    (factor.type === FACTOR_TYPES.totp && typeof factor.confirmedAt === "string" && factor.confirmedAt !== "")
  ));
}

/**
 * The account's set by position, from Core's `recoveryCodes: { total, remaining, used: [{ position,
 * usedAt }] }`: one row per code, 1 to `total`, the used ones with the time. Never the codes, which nobody
 * can read again. No rows while the account has no second factor -- codes are nothing without one, and the
 * panel's button to make new ones stands only beside a set (`totalRows`).
 */
export function readPhiAuthRecoveryCodeRows(
  answer: { factors?: unknown; recoveryCodes?: unknown } | null | undefined,
  codeTemplate: string,
): { rows: RecoveryCodeRow[]; summary: { remaining: number; total: number; fewLeft: boolean } } {
  const status = answer?.recoveryCodes;
  if (!hasSecondFactor(answer?.factors) || !isPhiRecord(status) || typeof status.total !== "number") {
    return { rows: [], summary: { remaining: 0, total: 0, fewLeft: false } };
  }
  const usedAt = new Map<number, string>();
  for (const entry of Array.isArray(status.used) ? status.used : []) {
    if (isPhiRecord(entry) && typeof entry.position === "number" && typeof entry.usedAt === "string") {
      usedAt.set(entry.position, entry.usedAt);
    }
  }
  const total = Math.max(0, Math.trunc(status.total));
  const remaining = typeof status.remaining === "number" ? status.remaining : total - usedAt.size;
  const rows = Array.from({ length: total }, (_, index) => ({
    position: index + 1,
    code: formatPhiTranslation(codeTemplate, [String(index + 1)]),
    usedAt: usedAt.get(index + 1) ?? null,
  }));
  return { rows, summary: { remaining, total, fewLeft: remaining <= FEW_LEFT } };
}

async function queryRecoveryCodes({
  resourceKey,
  params,
  signal,
}: PhiTableProviderQueryRequest): Promise<PhiTableProviderQueryResult> {
  if (resourceKey !== "recoveryCodes") {
    throw new PhiTableProviderError("resource-not-found", `Unknown Auth resource "${resourceKey}".`);
  }
  const answer = await readPhiTableProviderResponse<{ factors?: unknown; recoveryCodes?: unknown }>(
    await fetchPhiSharedRead(SECURITY_PATH, signal),
    RESPONSE_OPTIONS,
  );
  const { rows, summary } = readPhiAuthRecoveryCodeRows(
    answer,
    readPhiTableParamText(params, PHI_AUTH_TABLE_PARAM_KEYS.codeTemplate, "Code %1"),
  );
  return { rows, total: rows.length, summary };
}

/* A new set is the Page's Form in a dialog, whose answer the codes dialog shows; the Table only reads. */
async function mutateRecoveryCodes(request: PhiTableProviderMutationRequest) {
  if (request.resourceKey === "recoveryCodes" && request.kind === "action" && request.actionKey === "refresh") {
    return { status: "accepted" as const, invalidation: "view" as const };
  }
  throw new PhiTableProviderError("mutation-not-supported", "Recovery codes do not support this Table mutation.");
}

// Its own descriptor by key, not by position: a Provider added to the list must not take its place.
const resources = PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS
  .find((descriptor) => descriptor.key === PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes)?.resources ?? [];

export const PhiAuthRecoveryCodesTableProviderClient = createPhiTableProviderClient({
  key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes,
  resources,
  query: queryRecoveryCodes,
  mutate: mutateRecoveryCodes,
});
