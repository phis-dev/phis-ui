import "server-only";

import { PHI_BASE_ROLE_OPTIONS } from "@phis/contracts/access";
import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiMessageLabel, definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../../gateway/label-set";
import type { PhiGrantWords } from "../../ladder-grants";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_IDENTITY } from "../ids";

/*
 * The words of the grant surfaces: a person's access in the Users page, and the Internal Area's page
 * where a role's Manager hands out levels and duties. A "role" here is a ladder (Core's own such as
 * Accounting, or an Add-on's), named by Core's `label`. The role words are the contract's own labels
 * (`PHI_BASE_ROLE_OPTIONS`), the same source the edit Form translates them from.
 */
const PHI_USER_MANAGEMENT_GRANTS_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_USER_MANAGEMENT_RUNTIME_MODULE_IDENTITY, {
  key: "@phis/ui/modules/user-management/labels/grants",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    level_member: "Member",
    level_author: "Author",
    level_editor: "Editor",
    level_manager: "Manager",
    none: "None",
    granted: "Granted",
    not_granted: "Not granted",
    level: "Level",
    personal: "Personal",
    // %1 the Team, %2 the person's level in it.
    team: "Team %1 (%2)",
    ...Object.fromEntries(PHI_BASE_ROLE_OPTIONS.map((option) => [`role_${option.value}`, option.label])),
    role_description_admin: "Runs the whole Site; passes every check.",
    role_description_maintainer: "Keeps the Site running: structure, content, publishing, media and support.",
    role_description_builder: "Builds pages, layouts and navigation; uploads media.",
    role_description_author: "Writes and edits content and submits it for publishing; uploads media.",
    role_description_publisher: "Edits and publishes content, and writes the Site's translations.",
    role_description_supporter: "Works the support tickets and their conversations.",
    role_description_accountant: "Accounting and billing: invoices, payments and the product directory. Settings need Manager on Accounting.",
    role_description_staff: "Works for the Site and reaches the intra area.",
    error_failed: definePhiMessageLabel("The change was not saved."),
    error_self: definePhiMessageLabel("You cannot change your own access."),
    error_not_permitted: definePhiMessageLabel("You may not change this access."),
    error_level_too_high: definePhiMessageLabel("This level is above what you may grant."),
    error_manager_is_admins: definePhiMessageLabel("Only the Admin changes a Manager's grant."),
    error_ladder_unknown: definePhiMessageLabel("This role does not count on the Site."),
    error_user_not_member: definePhiMessageLabel("This person is no member of the Site."),
    error_invalid_grant: definePhiMessageLabel("Choose a role, a person and a level."),
    // Core refuses a level on one of its own roles (Accounting) for somebody without the Area's role (Accountant).
    error_role_required: definePhiMessageLabel("This person does not hold the Area role this needs. Give them the role first."),
    // Core refuses a level the role does not offer, and any level for somebody who is not staff (customers hold none).
    error_level_not_offered: definePhiMessageLabel("This role does not offer this level."),
    error_not_staff: definePhiMessageLabel("This person is not staff on this site. Only staff hold a level."),
    column_what: "What",
    column_role: "Role",
    column_own: "Granted personally",
    column_effective: "Counts as",
    column_origin: "Origin",
    column_name: "Name",
    column_level: "Level",
    column_duties: "Duties",
    column_name_hint: definePhiMessageLabel("The person who holds a level in this role."),
    column_level_hint: definePhiMessageLabel(
      "How far this person may act in the role: Member takes part, Author writes, Editor also edits others' work, Manager also hands out access. An inactive or reduced level is marked, with the reason.",
    ),
    column_duties_hint: definePhiMessageLabel("The tasks of this role the person takes on; a Manager holds all of them."),
    column_origin_hint: definePhiMessageLabel("Where the level comes from: granted to the person themselves (personal), or through a Team they belong to."),
    column_role_hint: definePhiMessageLabel("The role the level and duties on this row belong to."),
    column_what_hint: definePhiMessageLabel("The Core role, or the level or duty of the role, this row is about."),
    column_own_hint: definePhiMessageLabel("What was granted to this person directly; change it here if you may."),
    column_effective_hint: definePhiMessageLabel("What the person holds in the end: their own grant and their Teams' grants together."),
    access_action: "Access",
    access_title: "Access",
    access_description: definePhiMessageLabel(
      "Core roles, and per role the level and duties, with where each comes from. Core roles are changed in the person's record.",
    ),
    access_empty: definePhiMessageLabel("Nothing granted."),
    ladder_filter: "Role",
    ladder_filter_hint: definePhiMessageLabel("A role is an area of work, such as an Add-on or Accounting; a person holds it at a level, by their own grant or through a Team."),
    min_level_filter: "Lowest level",
    page_title: "Access",
    page_description: definePhiMessageLabel("Hand out the levels and duties of the roles you manage."),
    holders_title: "Who holds this role",
    holders_description: definePhiMessageLabel("Choose a role you manage. Select a person to change their own grant below."),
    holders_empty: definePhiMessageLabel("Nobody holds a level in this role yet."),
    holders_footer: "%1 people",
    // A level that does not count as granted (Core's `inactive`, by its `inactiveReason`).
    holders_inactive: "Inactive",
    holders_reduced: "Reduced",
    // `role`: a Core ladder's level held without the Area role it needs.
    holders_inactive_hint: definePhiMessageLabel(
      "The role this level needs is missing (for Accounting: Accountant). The level has no effect until the person holds it.",
    ),
    // `level`: a level the role no longer offers; it counts as the highest offered level below it.
    holders_inactive_level_hint: definePhiMessageLabel(
      "This role no longer offers the granted level. It counts as the level shown, the highest one below it that the role offers.",
    ),
    // `staff`: a person who is not Staff on the Site (no Core role, own or a Team's); customers hold no level.
    holders_inactive_staff_hint: definePhiMessageLabel(
      "This person is not staff on this site. The level has no effect until they hold a role here again.",
    ),
    own_description: definePhiMessageLabel("Your roles on this Site. A Manager of a role changes them."),
    own_title: "Your roles",
    own_empty: definePhiMessageLabel("You hold no role on this Site yet."),
    person_title: "Own grant of the selected person",
    person_empty: definePhiMessageLabel("Select a person above."),
    grant_action: "Grant access",
    grant_title: "Grant access",
    grant_submit: "Grant",
    grant_cancel: "Cancel",
    grant_done: definePhiMessageLabel("Access granted."),
    revoke_action: "Take back own grant",
    revoke_confirm_title: definePhiMessageLabel("Take back this person's own grant?"),
    revoke_confirm_text: definePhiMessageLabel("What a Team gives them stays."),
    revoke_confirm_ok: "Take back",
    field_ladder: "Role",
    field_ladder_required: definePhiMessageLabel("Choose a role."),
    field_person: "Person",
    field_person_hint: definePhiMessageLabel("Staff accounts only: a level opens no Area by itself."),
    field_person_required: definePhiMessageLabel("Choose a person."),
    field_level: "Level",
    field_level_required: definePhiMessageLabel("Choose a level."),
    field_duties: "Duties",
    field_duties_hint: definePhiMessageLabel("A Manager holds every duty."),
  },
});

/** Every word of the grant surfaces in the reader's language. */
export async function getPhiUserManagementGrantLabels(options: PhiGlobalTranslatorOptions) {
  const labels = await getPhiLabelSet(options, PHI_USER_MANAGEMENT_GRANTS_LABEL_SET);
  const words: PhiGrantWords = {
    levels: {
      member: labels.level_member,
      author: labels.level_author,
      editor: labels.level_editor,
      manager: labels.level_manager,
    },
    none: labels.none,
    granted: labels.granted,
    notGranted: labels.not_granted,
    level: labels.level,
    personal: labels.personal,
    team: labels.team,
    roles: Object.fromEntries(PHI_BASE_ROLE_OPTIONS.map((option) => [
      option.value,
      (labels as Record<string, string>)[`role_${option.value}`] ?? option.label,
    ])),
    roleDescriptions: Object.fromEntries(PHI_BASE_ROLE_OPTIONS.map((option) => [
      option.value,
      (labels as Record<string, string>)[`role_description_${option.value}`] ?? "",
    ])),
    errors: {
      failed: labels.error_failed,
      self: labels.error_self,
      not_permitted: labels.error_not_permitted,
      level_too_high: labels.error_level_too_high,
      manager_is_admins: labels.error_manager_is_admins,
      ladder_unknown: labels.error_ladder_unknown,
      user_not_member: labels.error_user_not_member,
      invalid_grant: labels.error_invalid_grant,
      role_required: labels.error_role_required,
      level_not_offered: labels.error_level_not_offered,
      not_staff: labels.error_not_staff,
    },
  };
  return { labels, words };
}
