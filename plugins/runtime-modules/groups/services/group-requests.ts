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

/** `POST /api/site/groups/invitations` (`PhiTeamInvitationInput`): the selected Team, an address, a level up to Editor. */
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
 * `group.can`): whether it is a Team, and whether they may invite into it. Read as the Controller's
 * condition state, so the invitation controls are there only where Core would take them.
 */
export function readPhiSelectedGroupAbilities(group: unknown): { team: boolean; canInvite: boolean } {
  if (!isPhiRecord(group)) return { team: false, canInvite: false };
  const team = readPhiSiteGroupKind(group.kind) === PhiSiteGroupKind.Team;
  const can = isPhiRecord(group.can) ? group.can : {};
  return { team, canInvite: team && can.invite === true };
}

/** A group row's field the cells may change; the kind is never one of them -- it is fixed when the group is made. */
const PHI_GROUP_EDITABLE_FLAGS = ["showMemberCompany", "threads", "crossGroupThreads"] as const;

export function readPhiGroupEditableFlag(fieldKey: string) {
  return PHI_GROUP_EDITABLE_FLAGS.find((key) => key === fieldKey) ?? null;
}
