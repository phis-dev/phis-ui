import { PhiMemberTokenFlag, PhiMemberTokenScope } from "@phis/contracts/member-token";

import { isPhiRecord } from "../../../../helpers/is-record";

/** The scope bits by the names the scope column maps to words, in the order of the bits. */
const SCOPE_NAMES = Object.entries(PhiMemberTokenScope).map(([name, bit]) => [name.toLowerCase(), bit] as const);

const readText = (value: unknown) => (typeof value === "string" && value ? value : null);

/** `GET /api/site/admin/member-tokens` as rows, or null where the answer is malformed. */
export function readPhiSiteMemberTokenRows(payload: unknown) {
  if (!isPhiRecord(payload) || !Array.isArray(payload.tokens)) return null;
  const rows = [];
  for (const token of payload.tokens) {
    if (!isPhiRecord(token) || !readText(token.id)
      || typeof token.scopeFlags !== "number" || typeof token.flags !== "number") return null;
    const scopeFlags = token.scopeFlags;
    rows.push({
      id: token.id as string,
      name: readText(token.name) ?? "",
      email: readText(token.email) ?? "",
      label: readText(token.label) ?? "",
      scopes: SCOPE_NAMES.filter(([, bit]) => (scopeFlags & bit) !== 0).map(([name]) => name),
      createdAt: readText(token.createdAt),
      expiresAt: readText(token.expiresAt),
      lastUsedAt: readText(token.lastUsedAt),
      operatorIssued: (token.flags & PhiMemberTokenFlag.OperatorIssued) !== 0,
    });
  }
  return rows;
}

/** `GET /api/site/admin/users/identities` as rows, or null where the answer is malformed. */
export function readPhiMemberIdentityRows(payload: unknown) {
  if (!isPhiRecord(payload) || !Array.isArray(payload.identities)) return null;
  const rows = [];
  for (const identity of payload.identities) {
    if (!isPhiRecord(identity) || !Number.isSafeInteger(identity.id) || !readText(identity.providerKey)) return null;
    rows.push({
      id: String(identity.id),
      providerKey: identity.providerKey as string,
      createdAt: readText(identity.createdAt),
      lastUsedAt: readText(identity.lastUsedAt),
    });
  }
  return rows;
}

/** Core's refusal codes the two Tables say in the Page's words (`params.words`). */
export function readPhiAccountRefusalText(payload: unknown, params: unknown) {
  const code = isPhiRecord(payload) ? payload.code : null;
  const words = isPhiRecord(params) && isPhiRecord(params.words) ? params.words : null;
  return typeof code === "string" && words ? readText(words[code]) : null;
}
