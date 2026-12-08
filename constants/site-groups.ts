/**
 * The membership ladder, taken from the contract rather than mirrored here.
 *
 * Mirroring is what went wrong: this file counted three levels where phis counts four, so what it
 * called a Manager was phis's Editor. A selector offering it granted a level without the bit that
 * administers membership, and a member list showed a level the viewer did not hold.
 *
 * The UI still decides nothing with these -- who may set which level is settled server-side -- but it
 * has to name and offer them, and it can only do that against the same ladder.
 */

export {
  PhiGroupMembershipFlags,
  PHI_GROUP_MEMBERSHIP_LEVELS,
  readPhiGroupMembershipLevel as normalizePhiGroupMembershipFlags,
  type PhiGroupMembershipFlagValue,
} from "@phis/contracts/site-groups";

/**
 * A group's kind (Team 1, Company 2, Project 3), fixed when the group is made: only a Team carries rights
 * (Core roles, ladder levels and duties for its members). Taken from the contract, never mirrored, for a
 * Module package that names a kind -- the Support Module's queues are Teams.
 */
export {
  PhiSiteGroupKind,
  PHI_SITE_GROUP_KIND_OPTIONS,
  readPhiSiteGroupKind,
  type PhiSiteGroupKindValue,
} from "@phis/contracts/site-groups";
