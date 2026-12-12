import { PHI_BASE_ROLE_OPTIONS, PHI_TEAM_GRANTABLE_ROLE_MASK } from "@phis/contracts/access";
import { PHIS_LADDER_LEVELS_ALL, type PhiTeamDutyGrant, type PhiTeamGrants, type PhiTeamLadderGrant } from "@phis/contracts/levels";
import { PhiGroupMembershipFlags, readPhiGroupMembershipLevel } from "@phis/contracts/site-groups";
import {
  describePhiLadderLevels,
  isPhiGrantViewerAdmin,
  listPhiGrantableLevelOptions,
  type PhiGrantLadder,
  type PhiGrantWords,
} from "./ladder-grants";
import { PHI_GRANT_NO_LEVEL, PHI_GRANT_OFF, PHI_GRANT_ON } from "../../constants/grant-provider-keys";

/*
 * What a Team carries (`/api/site/grants/teams`), as the Groups administration shows and changes it. Only
 * the Admin Area places it; the vocabulary is `ladder-grants.ts`.
 */

/**
 * One row of a Team's access: a Core role it gives every member (`on`/`off`, the Admin's alone, never
 * Admin, Maintainer or Staff -- every member of a Team is Staff already, `PHI_TEAM_GRANTABLE_ROLE_MASK`), a ladder's highest level (none, Member, Author, Editor) or one duty with the Team
 * level that holds it (none or a level). `editable` is the viewer's standing on that row.
 */
export type PhiTeamAccessRow = {
  key: string;
  kind: "role" | "level" | "duty";
  groupId: number;
  ladder: string | null;
  /** What the row's ladder is called (`PhiGrantLadder.label`); null for a Core role. */
  ladderLabel: string | null;
  subject: string;
  description: string;
  value: string;
  valueOptions: { value: string; label: string }[];
  editable: boolean;
};

/** A Team's grants as rows: the Core roles a Team may carry, then per ladder its level and each duty. */
export function projectPhiTeamAccessRows({
  team,
  ladders,
  words,
}: {
  team: PhiTeamGrants;
  ladders: readonly PhiGrantLadder[];
  words: PhiGrantWords;
}): PhiTeamAccessRow[] {
  const admin = isPhiGrantViewerAdmin(ladders);
  const switchOptions = [{ value: PHI_GRANT_OFF, label: words.notGranted }, { value: PHI_GRANT_ON, label: words.granted }];
  const rows: PhiTeamAccessRow[] = PHI_BASE_ROLE_OPTIONS
    .filter((option) => (option.flag & PHI_TEAM_GRANTABLE_ROLE_MASK) !== 0)
    .map((option) => ({
      key: `role:${option.value}`,
      kind: "role" as const,
      groupId: team.groupId,
      ladder: null,
      ladderLabel: null,
      subject: words.roles[option.value] ?? option.label,
      description: words.roleDescriptions[option.value] ?? "",
      value: (team.coreRoleFlags & option.flag) !== 0 ? PHI_GRANT_ON : PHI_GRANT_OFF,
      valueOptions: admin ? switchOptions : [],
      editable: admin,
    }));
  for (const ladder of ladders) {
    const grant = team.ladders.find((entry) => entry.ladder === ladder.ladder);
    const editable = ladder.grantableLevelMax > 0;
    rows.push({
      key: `level:${ladder.ladder}`,
      kind: "level",
      groupId: team.groupId,
      ladder: ladder.ladder,
      ladderLabel: ladder.label,
      subject: words.level,
      description: describePhiLadderLevels(ladder, words, PhiGroupMembershipFlags.Editor),
      value: String(grant?.maxLevel ?? 0),
      // A Team carries Editor at most, whoever grants it, and only a level the ladder offers.
      valueOptions: editable ? listPhiGrantableLevelOptions(PhiGroupMembershipFlags.Editor, ladder.levels, words, true) : [],
      editable,
    });
    for (const duty of ladder.duties) {
      const entry = grant?.duties.find((candidate) => candidate.duty === duty.bit);
      // A duty sits beside the Team's level on that ladder: without one, there is nothing to add it to.
      const dutyEditable = editable && grant !== undefined;
      rows.push({
        key: `duty:${ladder.ladder}:${duty.bit}`,
        kind: "duty",
        groupId: team.groupId,
        ladder: ladder.ladder,
        ladderLabel: ladder.label,
        subject: duty.label,
        description: duty.description,
        value: String(entry?.minTeamLevel ?? 0),
        // The Team level a member must stand at to hold the duty -- the Team's levels, not the ladder's, so all
        // four; a Manager of the Team counts too.
        valueOptions: dutyEditable ? listPhiGrantableLevelOptions(PhiGroupMembershipFlags.Manager, PHIS_LADDER_LEVELS_ALL, words, true) : [],
        editable: dutyEditable,
      });
    }
  }
  return rows;
}

/** The Team's grants with one row's cell changed, as the whole object `PUT /api/site/grants/teams` replaces. */
export function applyPhiTeamAccessChange(team: PhiTeamGrants, rowKey: string, value: unknown): PhiTeamGrants | null {
  const [kind, ...rest] = rowKey.split(":");
  if (kind === "role") {
    const option = PHI_BASE_ROLE_OPTIONS.find((candidate) => candidate.value === rest.join(":"));
    if (!option || (option.flag & PHI_TEAM_GRANTABLE_ROLE_MASK) === 0) return null;
    if (value !== PHI_GRANT_ON && value !== PHI_GRANT_OFF) return null;
    const coreRoleFlags = value === PHI_GRANT_ON ? team.coreRoleFlags | option.flag : team.coreRoleFlags & ~option.flag;
    return { ...team, coreRoleFlags };
  }
  const level = value === PHI_GRANT_NO_LEVEL ? 0 : readPhiGroupMembershipLevel(Number(value));
  if (level === null || (level !== 0 && String(level) !== value)) return null;
  if (kind === "level") {
    const ladder = rest.join(":");
    if (!ladder || level > PhiGroupMembershipFlags.Editor) return null;
    const others = team.ladders.filter((entry) => entry.ladder !== ladder);
    const before = team.ladders.find((entry) => entry.ladder === ladder);
    const ladders: PhiTeamLadderGrant[] = level === 0
      ? others
      : [...others, { ladder: ladder as PhiTeamLadderGrant["ladder"], maxLevel: level, duties: before?.duties ?? [] }];
    return { ...team, ladders };
  }
  if (kind === "duty") {
    const bit = Number(rest.pop());
    const ladder = rest.join(":");
    const before = team.ladders.find((entry) => entry.ladder === ladder);
    if (!before || !Number.isInteger(bit) || bit < 0 || bit > 4) return null;
    const duties: PhiTeamDutyGrant[] = [
      ...before.duties.filter((entry) => entry.duty !== bit),
      ...(level === 0 ? [] : [{ duty: bit as PhiTeamDutyGrant["duty"], minTeamLevel: level }]),
    ].sort((left, right) => left.duty - right.duty);
    return { ...team, ladders: team.ladders.map((entry) => entry.ladder === ladder ? { ...entry, duties } : entry) };
  }
  return null;
}
