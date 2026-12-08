import "server-only";

import { PHI_BASE_ROLE_OPTIONS } from "@phis/contracts/access";
import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiMessageLabel, definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../../gateway/label-set";
import type { PhiGrantWords } from "../../ladder-grants";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_IDENTITY } from "../ids";

/*
 * The words of the grant surfaces: a person's access in the Users page, and the Internal Area's page
 * where an Add-on's Manager hands out levels and duties. The role words are the contract's own labels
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
    error_failed: definePhiMessageLabel("The change was not saved."),
    error_self: definePhiMessageLabel("You cannot change your own access."),
    error_not_permitted: definePhiMessageLabel("You may not change this access."),
    error_level_too_high: definePhiMessageLabel("This level is above what you may grant."),
    error_manager_is_admins: definePhiMessageLabel("Only the Admin changes a Manager's grant."),
    error_ladder_unknown: definePhiMessageLabel("This Add-on does not count on the Site."),
    error_user_not_member: definePhiMessageLabel("This person is no member of the Site."),
    error_invalid_grant: definePhiMessageLabel("Choose an Add-on, a person and a level."),
    column_what: "What",
    column_addon: "Add-on",
    column_own: "Own grant",
    column_effective: "Effective",
    column_origin: "Origin",
    column_name: "Name",
    column_level: "Level",
    column_duties: "Duties",
    access_action: "Access",
    access_title: "Access",
    access_description: definePhiMessageLabel(
      "Core roles, and per Add-on the level and duties, with where each comes from. Core roles are changed in the person's record.",
    ),
    access_empty: definePhiMessageLabel("Nothing granted."),
    ladder_filter: "Add-on",
    ladder_filter_hint: definePhiMessageLabel("People who stand on this Add-on, by their own grant or a Team's."),
    min_level_filter: "Lowest level",
    page_title: "Staff access",
    page_description: definePhiMessageLabel("Hand out the levels and duties of the Add-ons you manage."),
    holders_title: "Who stands on the Add-on",
    holders_description: definePhiMessageLabel("Choose an Add-on you manage. Select a person to change their own grant below."),
    holders_empty: definePhiMessageLabel("Nobody holds a level on this Add-on yet."),
    holders_footer: "%1 people",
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
    field_ladder: "Add-on",
    field_ladder_required: definePhiMessageLabel("Choose an Add-on."),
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
    errors: {
      failed: labels.error_failed,
      self: labels.error_self,
      not_permitted: labels.error_not_permitted,
      level_too_high: labels.error_level_too_high,
      manager_is_admins: labels.error_manager_is_admins,
      ladder_unknown: labels.error_ladder_unknown,
      user_not_member: labels.error_user_not_member,
      invalid_grant: labels.error_invalid_grant,
    },
  };
  return { labels, words };
}
