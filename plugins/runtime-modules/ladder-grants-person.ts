import { PHI_BASE_ROLE_OPTIONS, PhiBaseRole } from "@phis/contracts/access";
import type { PhiGrantOrigin, PhiUserStanding } from "@phis/contracts/levels";
import { PhiGroupMembershipFlags, readPhiGroupMembershipLevel } from "@phis/contracts/site-groups";
import { isPhiRecord } from "../../helpers/is-record";
import {
  describePhiGrantOrigin,
  describePhiLadderLevels,
  describePhiLadderLevel,
  listPhiGrantableLevelOptions,
  type PhiGrantLadder,
  type PhiGrantWords,
} from "./ladder-grants";
import { PHI_GRANT_NO_LEVEL, PHI_GRANT_OFF, PHI_GRANT_ON } from "../../constants/grant-provider-keys";

/*
 * One person's access and everybody on one ladder, as the User Management surfaces show and change them
 * (`/api/site/grants/standing`, `holders`, `personal`). The vocabulary is `ladder-grants.ts`.
 */

/**
 * One row of a person's access: a Core role, a ladder's level, or one of its duties. Its key starts with the
 * person (`7/level:@phis/shop`, `7/duty:@phis/shop:0`), so a change names whose grant it is. `personal` is the
 * person's own grant as the cell holds it (`"0"`/`"7"` for a level, `on`/`off` for a duty or role);
 * `effective` what they hold with their Teams; `origins` where it comes from. `editable` is the viewer's
 * standing, read off the ladders Core answered: a ladder's Manager or the Admin, never on their own
 * account, and only the Admin touches a Manager's grant. `personalOptions` are the values a cell offers.
 */
export type PhiUserAccessRow = {
  key: string;
  kind: "role" | "level" | "duty";
  userId: number;
  ladder: string | null;
  /** What the row's ladder is called (`PhiGrantLadder.label`); null for a Core role. */
  ladderLabel: string | null;
  subject: string;
  description: string;
  personal: string;
  personalOptions: { value: string; label: string }[];
  effective: string;
  origins: string;
  editable: boolean;
  /** The person's own grant on the row's ladder, kept for the change a cell makes. */
  personalLevel: number;
  personalDuties: number;
  /**
   * Core's `inactiveReason` of the row's ladder, on its level row: `"inactive"` where nothing counts (`staff`,
   * `role`), `"reduced"` where it counts as a lower level (`level`), empty where it counts as granted and on
   * every other row. `inactiveHint` is the reason said in the reader's language, empty alike.
   */
  levelState: "inactive" | "reduced" | "";
  inactiveHint: string;
};

function personalOf(origins: readonly ({ origin: PhiGrantOrigin; level: number; duties: number })[]) {
  const own = origins.find((entry) => entry.origin.kind === "personal");
  return { level: own ? readPhiGroupMembershipLevel(own.level) ?? 0 : 0, duties: own?.duties ?? 0 };
}

/**
 * A person's standing as rows: their Core roles first (each with where it comes from; changed in the
 * person's own record, so never editable here), then per ladder the level and each declared duty. A
 * ladder the person holds nothing on is listed too, so a grant can be made where there was none.
 * `ladderFilter` narrows it to one ladder and leaves the roles out (the Add-on page).
 */
export function projectPhiUserAccessRows({
  standing,
  ladders,
  words,
  self,
  ladderFilter,
  heldOnly = false,
  inactiveHints,
}: {
  standing: PhiUserStanding;
  ladders: readonly PhiGrantLadder[];
  words: PhiGrantWords;
  self: boolean;
  ladderFilter?: string | null;
  /** Lists only the ladders the person holds something on (the Admin holds every one): the own-roles view. */
  heldOnly?: boolean;
  /** What the hint beside a level that does not count says, by reason, in the reader's language. */
  inactiveHints: PhiLadderHolderInactiveHints;
}): PhiUserAccessRow[] {
  const rows: PhiUserAccessRow[] = [];
  const userId = standing.userId;
  if (!ladderFilter) {
    for (const option of PHI_BASE_ROLE_OPTIONS) {
      if ((standing.coreRoles.flags & option.flag) === 0) continue;
      const givers = standing.coreRoles.origins.filter((entry) => (entry.flags & option.flag) !== 0);
      rows.push({
        key: `${userId}/role:${option.value}`,
        kind: "role",
        userId,
        ladder: null,
        ladderLabel: null,
        subject: words.roles[option.value] ?? option.label,
        description: words.roleDescriptions[option.value] ?? "",
        personal: givers.some((entry) => entry.origin.kind === "personal") ? PHI_GRANT_ON : PHI_GRANT_OFF,
        personalOptions: [],
        effective: PHI_GRANT_ON,
        origins: givers.map((entry) => describePhiGrantOrigin(entry.origin, words)).join(" · "),
        editable: false,
        personalLevel: 0,
        personalDuties: 0,
        levelState: "",
        inactiveHint: "",
      });
    }
  }
  const admin = (standing.coreRoles.flags & PhiBaseRole.Admin) !== 0;
  for (const ladder of ladders) {
    if (ladderFilter && ladder.ladder !== ladderFilter) continue;
    const held = standing.ladders.find((entry) => entry.ladder === ladder.ladder);
    if (heldOnly && !held && !admin) continue;
    const origins = held?.origins ?? [];
    const personal = personalOf(origins);
    // The Admin holds every level and duty without a grant; a person who is Admin is shown so.
    const effectiveLevel = admin ? PhiGroupMembershipFlags.Manager : readPhiGroupMembershipLevel(held?.level) ?? 0;
    const effectiveDuties = admin || effectiveLevel === PhiGroupMembershipFlags.Manager ? 0b11111 : held?.duties ?? 0;
    const editable = ladder.grantableLevelMax > 0 && !self
      && (personal.level < PhiGroupMembershipFlags.Manager || ladder.grantableLevelMax === PhiGroupMembershipFlags.Manager);
    const reason = held?.inactiveReason ?? null;
    const base = {
      userId, ladder: ladder.ladder, ladderLabel: ladder.label, personalLevel: personal.level, personalDuties: personal.duties,
      levelState: "" as const, inactiveHint: "",
    };
    rows.push({
      ...base,
      key: `${userId}/level:${ladder.ladder}`,
      kind: "level",
      levelState: reason === null ? "" : reason === "level" ? "reduced" : "inactive",
      inactiveHint: reason === null ? "" : inactiveHints[reason],
      subject: words.level,
      description: describePhiLadderLevels(ladder, words),
      personal: String(personal.level),
      personalOptions: editable ? listPhiGrantableLevelOptions(ladder.grantableLevelMax, ladder.levels, words, true) : [],
      effective: String(effectiveLevel),
      origins: origins.filter((entry) => entry.level > 0)
        .map((entry) => `${describePhiGrantOrigin(entry.origin, words)}: ${describePhiLadderLevel(entry.level, words)}`)
        .join(" · "),
      editable,
    });
    for (const duty of ladder.duties) {
      const mask = 1 << duty.bit;
      // A duty is granted beside a level: without one of the person's own there is nothing to add it to.
      const dutyEditable = editable && personal.level > 0;
      rows.push({
        ...base,
        key: `${userId}/duty:${ladder.ladder}:${duty.bit}`,
        kind: "duty",
        subject: duty.label,
        description: duty.description,
        personal: (personal.duties & mask) !== 0 ? PHI_GRANT_ON : PHI_GRANT_OFF,
        personalOptions: dutyEditable
          ? [{ value: PHI_GRANT_OFF, label: words.notGranted }, { value: PHI_GRANT_ON, label: words.granted }]
          : [],
        effective: (effectiveDuties & mask) !== 0 ? PHI_GRANT_ON : PHI_GRANT_OFF,
        origins: origins.filter((entry) => (entry.duties & mask) !== 0)
          .map((entry) => describePhiGrantOrigin(entry.origin, words))
          .join(" · "),
        editable: dutyEditable,
      });
    }
  }
  return rows;
}

/** The person a row key of `projectPhiUserAccessRows` names, or null. */
export function readPhiUserAccessRowUserId(key: unknown): number | null {
  const text = typeof key === "string" ? key : "";
  const userId = Number(text.slice(0, text.indexOf("/")));
  return text.indexOf("/") > 0 && Number.isSafeInteger(userId) && userId > 0 ? userId : null;
}

/** The request a changed `personal` cell makes: the person's grant on that ladder set anew, or taken back. */
export type PhiPersonalGrantRequest =
  | { method: "PUT"; body: { userId: number; grant: { ladder: string; level: number; duties: number } } }
  | { method: "DELETE"; body: { userId: number; ladder: string } };

/**
 * What a cell change asks of `/api/site/grants/personal`, or null where it changes nothing. A level of
 * none takes the grant back with its duties; a duty is set beside the level the person holds.
 */
export function shapePhiPersonalGrantChange(
  row: Pick<PhiUserAccessRow, "kind" | "userId" | "ladder" | "personalLevel" | "personalDuties" | "key">,
  value: unknown,
): PhiPersonalGrantRequest | null {
  if (!row.ladder || row.kind === "role") return null;
  if (row.kind === "level") {
    if (value === PHI_GRANT_NO_LEVEL) {
      return row.personalLevel > 0 ? { method: "DELETE", body: { userId: row.userId, ladder: row.ladder } } : null;
    }
    const level = readPhiGroupMembershipLevel(Number(value));
    if (level === null || String(level) !== value) return null;
    return { method: "PUT", body: { userId: row.userId, grant: { ladder: row.ladder, level, duties: row.personalDuties } } };
  }
  if (row.personalLevel <= 0 || (value !== PHI_GRANT_ON && value !== PHI_GRANT_OFF)) return null;
  const bit = Number(row.key.slice(row.key.lastIndexOf(":") + 1));
  if (!Number.isInteger(bit) || bit < 0 || bit > 4) return null;
  const duties = value === PHI_GRANT_ON ? row.personalDuties | (1 << bit) : row.personalDuties & ~(1 << bit);
  return {
    method: "PUT",
    body: { userId: row.userId, grant: { ladder: row.ladder, level: row.personalLevel, duties } },
  };
}

/* ------------------------------------------------------------------------------------------------ */
/* Who stands on one ladder (the Add-on page)                                                       */
/* ------------------------------------------------------------------------------------------------ */

export type PhiLadderHolderRow = {
  userId: string;
  ladder: string;
  displayName: string;
  level: string;
  duties: string[];
  origins: string;
  /** Whether the person has a grant of their own here, which is what Remove takes back. */
  personal: boolean;
  /** Whether this viewer may take it back: their own account never, a Manager's grant only as the Admin. */
  removable: boolean;
  /**
   * Core's `inactive`: the person's grants do not count as granted -- not Staff (`staff`) or without the Area
   * role a Core ladder needs (`role`, Accounting without Accountant), so they count for nothing; or a level the
   * ladder no longer offers (`level`), counted as the highest offered one below it (`level` above).
   */
  inactive: boolean;
  /** Core's `inactiveReason`, null where the grants count as granted. */
  inactiveReason: PhiLadderHolderInactiveReason | null;
  /**
   * The level cell's tag: `"inactive"` where nothing counts (`staff`, `role`), `"reduced"` where it counts as a
   * lower level (`level`), empty where it counts as granted.
   */
  levelState: "inactive" | "reduced" | "";
  /** The hint beside such a level (the column's `info`), by its reason; empty where the level counts. */
  inactiveHint: string;
};

/** Why a holder's grants do not count as granted (Core's `inactiveReason`). */
export type PhiLadderHolderInactiveReason = "staff" | "role" | "level";

const INACTIVE_REASONS: readonly PhiLadderHolderInactiveReason[] = ["staff", "role", "level"];

/** The hints the holders Table shows beside such a level, one per reason, in the reader's language. */
export type PhiLadderHolderInactiveHints = Readonly<Record<PhiLadderHolderInactiveReason, string>>;

/**
 * Core's `inactive` and `inactiveReason` of one holder, read strictly: absent is a level that counts; an
 * `inactive` that is not true or false, or one without a known reason, is an answer this surface does not
 * understand, said as one rather than shown as active.
 */
function readHolderInactive(entry: Record<string, unknown>, userId: number): PhiLadderHolderInactiveReason | null {
  if (entry.inactive === undefined) return null;
  if (typeof entry.inactive !== "boolean") {
    throw new Error(`The holders answer gives person #${userId} an "inactive" that is not true or false.`);
  }
  if (!entry.inactive) return null;
  const reason = entry.inactiveReason;
  if (!INACTIVE_REASONS.includes(reason as PhiLadderHolderInactiveReason)) {
    throw new Error(`The holders answer gives person #${userId} no known "inactiveReason".`);
  }
  return reason as PhiLadderHolderInactiveReason;
}

/** The answer of `GET /api/site/grants/holders` as rows, each duty by the ladder's name for it. */
export function projectPhiLadderHolderRows({
  payload,
  ladder,
  words,
  viewerUserId,
  inactiveHints,
}: {
  payload: unknown;
  ladder: PhiGrantLadder;
  words: PhiGrantWords;
  viewerUserId: number | null;
  /** What the hint beside such a level says, by reason, in the reader's language. */
  inactiveHints: PhiLadderHolderInactiveHints;
}): PhiLadderHolderRow[] {
  const holders = isPhiRecord(payload) && Array.isArray(payload.holders) ? payload.holders : [];
  return holders.flatMap((entry): PhiLadderHolderRow[] => {
    if (!isPhiRecord(entry) || !Number.isSafeInteger(entry.userId) || (entry.userId as number) <= 0) return [];
    const userId = entry.userId as number;
    const origins = Array.isArray(entry.origins)
      ? entry.origins.filter((origin): origin is { origin: PhiGrantOrigin; level: number; duties: number } =>
        isPhiRecord(origin) && isPhiRecord(origin.origin) && typeof origin.level === "number" && typeof origin.duties === "number")
      : [];
    const own = personalOf(origins);
    const level = readPhiGroupMembershipLevel(entry.level) ?? 0;
    const duties = typeof entry.duties === "number" ? entry.duties : 0;
    const inactiveReason = readHolderInactive(entry, userId);
    return [{
      userId: String(userId),
      ladder: ladder.ladder,
      displayName: typeof entry.displayName === "string" && entry.displayName.trim() ? entry.displayName.trim() : `#${userId}`,
      level: String(level),
      duties: ladder.duties.filter((duty) => level === PhiGroupMembershipFlags.Manager || (duties & (1 << duty.bit)) !== 0)
        .map((duty) => duty.label),
      origins: origins.map((origin) =>
        `${describePhiGrantOrigin(origin.origin, words)}: ${describePhiLadderLevel(origin.level, words)}`).join(" · "),
      personal: own.level > 0,
      removable: own.level > 0 && userId !== viewerUserId && ladder.grantableLevelMax > 0
        && (own.level < PhiGroupMembershipFlags.Manager || ladder.grantableLevelMax === PhiGroupMembershipFlags.Manager),
      inactive: inactiveReason !== null,
      inactiveReason,
      levelState: inactiveReason === null ? "" : inactiveReason === "level" ? "reduced" : "inactive",
      inactiveHint: inactiveReason === null ? "" : inactiveHints[inactiveReason],
    }];
  });
}

/**
 * The values of the grant Form as `/api/site/grants/personal` takes them, or null where they are not one:
 * a ladder, a person, a level from Member up, and the duties as the Form's flags number.
 */
export function shapePhiGrantFormValues(values: unknown): PhiPersonalGrantRequest | null {
  if (!isPhiRecord(values)) return null;
  const ladder = typeof values.ladder === "string" ? values.ladder.trim() : "";
  const userId = Number(values.userId);
  const level = readPhiGroupMembershipLevel(Number(values.level));
  const duties = values.duties === undefined || values.duties === null ? 0 : Number(values.duties);
  if (!ladder || !Number.isSafeInteger(userId) || userId <= 0 || level === null
    || !Number.isInteger(duties) || duties < 0 || duties > 0b11111) {
    return null;
  }
  return { method: "PUT", body: { userId, grant: { ladder, level, duties } } };
}
