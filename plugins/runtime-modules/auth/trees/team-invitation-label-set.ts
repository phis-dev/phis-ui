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
      "If you are in the Team now, sign in to start. A new account receives an email to set its password. "
        + "Where an account first needs to be made staff, the Site's administrators decide and you will hear from them.",
    ),
    details_title: "Invitation",
    team_label: "Team",
    invalid_title: "Invalid link",
    invalid_text: definePhiMessageLabel("This invitation link is invalid."),
    expired_title: "Expired invitation",
    expired_text: definePhiMessageLabel("This invitation has expired. Ask the Team for a new one."),
    closed_title: "Invitation closed",
    closed_text: definePhiMessageLabel("This invitation has been used, withdrawn, or its Team is no longer in service."),
    used_text: definePhiMessageLabel("This invitation has been used already."),
    retired_text: definePhiMessageLabel("This Team is no longer in service."),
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
      retired: labels.retired_text,
    },
    feedback: {
      successTitle: labels.success_title,
      successText: labels.success_text,
      errorTitle: labels.error_title,
      errorText: labels.error_text,
    },
    preview: {
      title: labels.details_title,
      fields: { team: labels.team_label },
      status: {
        expired: { title: labels.expired_title, text: labels.expired_text },
        closed: { title: labels.closed_title, text: labels.closed_text },
        invalid_token: { title: labels.invalid_title, text: labels.invalid_text },
        invitation_unknown: { title: labels.invalid_title, text: labels.invalid_text },
        error: { title: labels.error_title, text: labels.error_text },
      },
    },
  };
}
