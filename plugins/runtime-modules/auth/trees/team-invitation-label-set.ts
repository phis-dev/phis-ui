import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiMessageLabel, definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../../gateway/label-set";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "../ids";

const PHI_TEAM_INVITATION_LABEL_SET = definePhiRuntimeModuleLabelSet({ moduleId: PHI_AUTH_RUNTIME_MODULE_ID }, {
  key: "@phis/ui/modules/auth/labels/team-invitation",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    accept_label: "Accept invitation",
    token_required: definePhiMessageLabel("The invitation link is incomplete."),
    success_title: "Invitation accepted",
    success_text: definePhiMessageLabel(
      "The account with the address this invitation was sent to has joined. "
        + "If you are signed in with it, you can start; otherwise sign in with it. "
        + "A new account for a Team receives an email to set its password. Where an account first needs to be "
        + "made staff, the Site's administrators decide and you will hear from them.",
    ),
    details_title: "Invitation",
    team_label: "Team",
    company_label: "Company",
    project_label: "Project",
    invalid_title: "Invalid link",
    invalid_text: definePhiMessageLabel("This invitation link is invalid."),
    expired_title: "Expired invitation",
    expired_text: definePhiMessageLabel("This invitation has expired. Ask the group for a new one."),
    closed_title: "Invitation closed",
    closed_text: definePhiMessageLabel("This invitation has been used, withdrawn, or its group is no longer in service."),
    used_text: definePhiMessageLabel("This invitation has been used already."),
    revoked_text: definePhiMessageLabel("This invitation has been withdrawn."),
    retired_text: definePhiMessageLabel("This group is no longer in service."),
    account_required_title: "Account needed",
    account_required_text: definePhiMessageLabel(
      "Register with the address this invitation was sent to, or add it to your account. Then open the link in the email again.",
    ),
    error_title: "Invitation not accepted",
    error_text: definePhiMessageLabel("The invitation could not be accepted."),
  },
});

/**
 * The Form's words and the preview's: a label per field the preview phase answers, and a title and a text
 * per status it reports, under the status's own name (`form-preview`).
 */
export async function getPhiTeamInvitationFormLabels(options: PhiGlobalTranslatorOptions) {
  const labels = await getPhiLabelSet(options, PHI_TEAM_INVITATION_LABEL_SET);
  return {
    fields: { token: { required: labels.token_required } },
    actions: { submitLabel: labels.accept_label },
    errors: {
      invalidToken: labels.invalid_text,
      expired: labels.expired_text,
      used: labels.used_text,
      revoked: labels.revoked_text,
      retired: labels.retired_text,
      accountRequired: labels.account_required_text,
    },
    feedback: {
      successTitle: labels.success_title,
      successText: labels.success_text,
      errorTitle: labels.error_title,
      errorText: labels.error_text,
    },
    preview: {
      title: labels.details_title,
      fields: { team: labels.team_label, company: labels.company_label, project: labels.project_label },
      status: {
        expired: { title: labels.expired_title, text: labels.expired_text },
        closed: { title: labels.closed_title, text: labels.closed_text },
        account_required: { title: labels.account_required_title, text: labels.account_required_text },
        invalid_token: { title: labels.invalid_title, text: labels.invalid_text },
        invitation_unknown: { title: labels.invalid_title, text: labels.invalid_text },
        error: { title: labels.error_title, text: labels.error_text },
      },
    },
  };
}
