import { isPhiRecord } from "../../../../helpers/is-record";
import { PhiTableProviderError } from "../../../../types/table-widget";
import { describePhiLadderLevel, readPhiGrantWords, type PhiGrantWords } from "../../ladder-grants";

/*
 * The users list's rows as the Users Table draws them (phis-server `GET /api/site/admin/users`): what the
 * route answers, and two fields made of it -- `accountTags` and `levelTags`. Apart from the Provider so the
 * rows can be read without a request.
 */

/** One ladder a person holds a level on, as the users list answers it: the effective level and the ladder's label. */
type PhiUserManagementUserLevel = { ladder: string; label: string; level: number };

/** The words a level tag is made of, handed to the Table as `params.words`; read strictly. */
export function readPhiUserManagementUserWords(params: Record<string, unknown> | undefined): PhiGrantWords {
  try {
    return readPhiGrantWords(params?.words);
  } catch (cause) {
    throw new PhiTableProviderError("invalid-query", cause instanceof Error ? cause.message : "User list words are missing.");
  }
}

function readLevels(value: unknown): PhiUserManagementUserLevel[] {
  if (!Array.isArray(value)) throw new PhiTableProviderError("invalid-response", "User Management levels are invalid.");
  return value.map((entry) => {
    if (!isPhiRecord(entry) || typeof entry.ladder !== "string" || typeof entry.label !== "string"
      || typeof entry.level !== "number" || !Number.isInteger(entry.level)) {
      throw new PhiTableProviderError("invalid-response", "User Management level entry is invalid.");
    }
    return { ladder: entry.ladder, label: entry.label, level: entry.level };
  });
}

/**
 * One user row with what the Users Table draws besides the route's own fields:
 *
 * - `accountTags`: the account type first (`staff`, `customer`), then the effective Core role keys -- all
 *   but `staff`; the `staff` type itself is left out once a Core role is held, since any Core role implies
 *   Staff (owner, 2026-12-09);
 * - `levelTags`: per ladder the label and the level in the reader's words, "Accounting: Manager".
 */
export function projectPhiUserManagementUserRow(row: Record<string, unknown>, words: PhiGrantWords): Record<string, unknown> {
  const accountType = typeof row.accountType === "string" ? row.accountType : null;
  const roles = Array.isArray(row.effectiveRoleTags)
    ? row.effectiveRoleTags.filter((tag): tag is string => typeof tag === "string" && tag !== "staff")
    : [];
  const levels = readLevels(row.levels);
  return {
    ...row,
    levels,
    accountTags: accountType && !(accountType === "staff" && roles.length > 0) ? [accountType, ...roles] : roles,
    levelTags: levels.map((entry) => `${entry.label}: ${describePhiLadderLevel(entry.level, words)}`),
  };
}
