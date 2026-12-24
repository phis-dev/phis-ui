import { isPhiRecord } from "../../../../helpers/is-record";
import { phiBytesToStorageSize, phiStorageSizeToBytes } from "../../../../components/forms/storage-size";
import {
  PhiGroupMembershipFlags,
  PhiSiteGroupKind,
  readPhiGroupMembershipLevel,
  readPhiSiteGroupKind,
} from "@phis/contracts/site-groups";

/*
 * What the Groups Provider sends and reads beyond a plain relay, apart from the Provider so it can be
 * tested without one. Core's readers are strict about numbers (`kind`, `groupId`, `level`), and a Form's
 * choice field holds text, so these Forms submit to the Controller and the Provider writes the body.
 */

/** What an invitation can have become (phis-server, Welle 3); only `sent` is still open. */
export const PHI_GROUP_INVITATION_STATES = [
  "sent", "joined", "requested", "approved", "declined", "revoked", "expired",
] as const;

type PhiGroupInvitationState = (typeof PHI_GROUP_INVITATION_STATES)[number];

/**
 * `POST /api/site/groups` from the create Form's values: key, name and the kind as a number. `fixedKind`
 * is a Page's own kind (the App's Project), which replaces whatever the values say.
 */
export function shapePhiGroupCreateBody(
  values: unknown,
  fixedKind?: number | null,
): { key: string; name: string; kind: number } | null {
  if (!isPhiRecord(values)) return null;
  const key = typeof values.key === "string" ? values.key.trim() : "";
  const name = typeof values.name === "string" ? values.name.trim() : "";
  const kind = readPhiSiteGroupKind(fixedKind ?? Number(values.kind));
  if (!key || !name || kind === null) return null;
  return { key, name, kind };
}

/**
 * A group row's Space in the unit administration reads it in: megabytes, as the Media settings state every
 * quota. `null` stays `null` -- no Space yet, or no override of its own, which is the Site default.
 */
export function withPhiGroupSpaceSizes(row: Record<string, unknown>) {
  return {
    ...row,
    spaceUsedMegabytes: phiBytesToStorageSize(row.spaceUsedBytes),
    spaceQuotaMegabytes: phiBytesToStorageSize(row.spaceQuotaBytes),
  };
}

/**
 * `PATCH /api/site/media/spaces/group:<id>` from one edited cell of the administration list: the quota in
 * bytes (an emptied cell is `null`, the Site default) or the Profile's key. Anything else is no Space edit.
 */
export function shapePhiGroupSpaceBody(
  fieldKey: string,
  proposedValue: unknown,
): { quotaBytes: number | null } | { storageProfile: string } | null {
  if (fieldKey === "spaceQuotaMegabytes") {
    if (proposedValue === null) return { quotaBytes: null };
    if (typeof proposedValue !== "number" || !Number.isFinite(proposedValue) || proposedValue < 0) return null;
    return { quotaBytes: phiStorageSizeToBytes(proposedValue) };
  }
  if (fieldKey === "spaceStorageProfile") {
    const key = typeof proposedValue === "string" ? proposedValue.trim() : "";
    return key ? { storageProfile: key } : null;
  }
  return null;
}

/** `POST /api/site/groups/invitations` (`PhiGroupInvitationInput`): the selected group, an address, a level up to Editor. */
export function shapePhiGroupInvitationBody(
  values: unknown,
  groupId: unknown,
): { groupId: number; email: string; level: number } | null {
  if (!isPhiRecord(values)) return null;
  const id = Number(groupId);
  const email = typeof values.email === "string" ? values.email.trim() : "";
  const level = readPhiGroupMembershipLevel(Number(values.level));
  if (!Number.isSafeInteger(id) || id <= 0 || !email || level === null || level > PhiGroupMembershipFlags.Editor
    || String(level) !== String(values.level)) {
    return null;
  }
  return { groupId: id, email, level };
}

function readState(value: unknown): PhiGroupInvitationState | null {
  return PHI_GROUP_INVITATION_STATES.find((state) => state === value) ?? null;
}

/**
 * The answer of `GET /api/site/groups/invitations` as rows: the level and the state as an enum holds
 * them, and `open` for the one action an invitation still takes (withdrawing it while it is `sent`). A
 * state this surface does not know is not invented into one it does: the row is left out.
 */
export function readPhiGroupInvitationRows(payload: unknown) {
  const invitations = isPhiRecord(payload) && Array.isArray(payload.invitations) ? payload.invitations : [];
  return invitations.flatMap((entry) => {
    if (!isPhiRecord(entry) || !Number.isSafeInteger(entry.id)) return [];
    const state = readState(entry.state);
    if (!state) return [];
    return [{
      id: String(entry.id),
      email: typeof entry.email === "string" ? entry.email : "",
      level: String(readPhiGroupMembershipLevel(entry.level) ?? ""),
      state,
      open: state === "sent",
      createdAt: typeof entry.createdAt === "string" ? entry.createdAt : null,
      expiresAt: typeof entry.expiresAt === "string" ? entry.expiresAt : null,
    }];
  });
}

/**
 * What the selected group lets this viewer do, from `GET /api/site/groups?groupId=` (`group.kind`,
 * `group.can`): whether it is a Team (only a Team carries access), and whether they may invite into it,
 * add a person to it directly and nest other groups into it. Read as the Controller's condition state,
 * so those controls are there only where Core would take them.
 *
 * `canInvite`, `canAdd` and `canNest` are Core's `can.invite`, `can.add` and `can.nest` as they stand.
 * The kind rules are Core's, so none is repeated here -- a second copy is how the interface comes to
 * offer a `+` the write then refuses.
 */
export function readPhiSelectedGroupAbilities(group: unknown): {
  team: boolean; canInvite: boolean; canAdd: boolean; canNest: boolean;
} {
  if (!isPhiRecord(group)) return { team: false, canInvite: false, canAdd: false, canNest: false };
  const team = readPhiSiteGroupKind(group.kind) === PhiSiteGroupKind.Team;
  const can = isPhiRecord(group.can) ? group.can : {};
  return { team, canInvite: can.invite === true, canAdd: can.add === true, canNest: can.nest === true };
}

/*
 * Group nesting (0.15, owner, 2026-12-13): a group B is a member of a group A at a level, and B's members
 * hold A at that level through it. Core writes the derived rows into A's member list beside the direct
 * ones, so one person may stand in A's list more than once -- directly, and once per member group they
 * reach A through.
 */

/**
 * The levels a member group can hold: Member, Author, Editor. Never Manager -- a nested group grants
 * reach, and managing a group is a person's duty, not something a whole other group inherits. Core
 * refuses it (`invalid_nesting`); the Form does not offer it.
 */
export const PHI_GROUP_NESTING_LEVELS = [
  PhiGroupMembershipFlags.Member,
  PhiGroupMembershipFlags.Author,
  PhiGroupMembershipFlags.Editor,
] as const;

function readNestingLevel(value: unknown) {
  return PHI_GROUP_NESTING_LEVELS.find((level) => level === value) ?? null;
}

function readPositiveId(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

/**
 * A membership row's identity. One person can stand in a group's list several times now (directly, and
 * once per member group), so the pair alone no longer names a row: the source and the member group it
 * came through make it unique. The pair stays first -- a write reads the first two parts and nothing
 * else (`split(":", 2)`), because the write is about the person's own membership, never a derived row.
 */
function buildPhiGroupMembershipKey(
  groupId: number,
  row: Record<string, unknown>,
  viaGroupId: number | null,
) {
  return `${groupId}:${String(row.userId)}:${String(row.sourceProviderId)}:${String(row.sourceConnectionKey)}:${viaGroupId ?? ""}`;
}

/** `via` of a member row: null for a row of its own, the member group a derived row came through, else malformed. */
function readMemberVia(value: unknown): { groupId: number; name: string } | null | undefined {
  if (value === null) return null;
  if (!isPhiRecord(value)) return undefined;
  const groupId = readPositiveId(value.groupId);
  return groupId !== null && typeof value.name === "string" ? { groupId, name: value.name } : undefined;
}

/**
 * One row of `GET /api/site/groups?groupId=` (`members`) as the member Tables read it, or null where the
 * row is malformed.
 *
 * Whether the row may be changed here is Core's `editable` (written here, as `'local'`, in a group that
 * is administered here) -- no longer worked out from the source being Core: a group an Add-on hands to
 * the Site keeps the Add-on as its provider and is still written here (owner, 2026-12-13). `manageable`
 * adds that this viewer administers the group (`group.manages`). `editable` is read strictly: an answer
 * that does not say is no answer, and a guess either way would offer or hide the wrong controls.
 *
 * `via` becomes `viaName`, the one thing the Through column shows; the member group's id stays in the
 * row identity.
 */
export function readPhiGroupMemberRow(row: Record<string, unknown>, groupId: number, manages: boolean) {
  if (typeof row.editable !== "boolean") return null;
  const via = readMemberVia(row.via);
  if (via === undefined) return null;
  const { via: _via, ...rest } = row;
  return {
    ...rest,
    groupId,
    // A field edit has no query and an action has no row, so the identity carries the group (see above).
    membershipKey: buildPhiGroupMembershipKey(groupId, row, via?.groupId ?? null),
    // The level is an enum in the table, and an enum value is a string.
    membershipFlags: String(row.membershipFlags),
    editable: row.editable,
    manageable: manages && row.editable,
    viaName: via?.name ?? null,
  };
}

/**
 * `GET /api/site/groups/nesting?groupId=` (`memberGroups`) as rows of the member-groups Table, or null
 * where the answer is malformed. Each edge describes the group on the other end (here: the member group)
 * and whether this viewer may remove it (`editable`: a Core edge into a group they may nest into; an
 * Add-on's edge is read here and changed by the Add-on). The level and the kind as an enum holds them,
 * the state as a name for its badge.
 */
export function readPhiGroupNestingRows(payload: unknown) {
  if (!isPhiRecord(payload) || !Array.isArray(payload.memberGroups)) return null;
  const rows = [];
  for (const edge of payload.memberGroups) {
    if (!isPhiRecord(edge)) return null;
    const groupId = readPositiveId(edge.groupId);
    const memberGroupId = readPositiveId(edge.memberGroupId);
    const level = readNestingLevel(edge.level);
    if (groupId === null || memberGroupId === null || level === null
      || typeof edge.name !== "string" || typeof edge.key !== "string" || typeof edge.providerId !== "string"
      || typeof edge.retired !== "boolean" || typeof edge.editable !== "boolean") {
      return null;
    }
    const kind = readPhiSiteGroupKind(edge.kind);
    rows.push({
      // One edge per pair: the pair is the row, and removing it needs nothing else.
      edgeKey: `${groupId}:${memberGroupId}`,
      groupId: String(groupId),
      memberGroupId: String(memberGroupId),
      name: edge.name,
      key: edge.key,
      providerId: edge.providerId,
      kind: kind === null ? null : String(kind),
      level: String(level),
      retired: edge.retired,
      state: edge.retired ? "retired" : "active",
      editable: edge.editable,
    });
  }
  return rows;
}

/**
 * `PUT /api/site/groups/nesting` from the member-group Form's values: the selected group (which the
 * Controller adds), the group chosen in the Form, and a level up to Editor -- all numbers, as Core reads
 * them. Anything else is no body; Manager in particular never leaves here.
 */
export function shapePhiGroupNestingBody(
  values: unknown,
  groupId: unknown,
): { groupId: number; memberGroupId: number; level: number } | null {
  if (!isPhiRecord(values)) return null;
  const id = readPositiveId(groupId);
  const memberGroupId = readPositiveId(Number(values.memberGroupId));
  const level = readNestingLevel(Number(values.level));
  if (id === null || memberGroupId === null || level === null
    || String(memberGroupId) !== String(values.memberGroupId) || String(level) !== String(values.level)) {
    return null;
  }
  return { groupId: id, memberGroupId, level };
}

/** A group row's field the cells may change; the kind is never one of them -- it is fixed when the group is made. */
const PHI_GROUP_EDITABLE_FLAGS = ["showMemberCompany", "threads", "crossGroupThreads"] as const;

export function readPhiGroupEditableFlag(fieldKey: string) {
  return PHI_GROUP_EDITABLE_FLAGS.find((key) => key === fieldKey) ?? null;
}
