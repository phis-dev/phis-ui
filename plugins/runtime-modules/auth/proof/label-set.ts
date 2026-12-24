import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiMessageLabel, definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../../gateway/label-set";
import { getPhiAuthWorkflowBodyLabels } from "../../../../components/widgets/label-sets/auth-workflow";
import { PHI_AUTH_RUNTIME_MODULE_IDENTITY } from "../ids";
import type { PhiAuthProofLabels } from "./labels";

const PHI_AUTH_PROOF_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_AUTH_RUNTIME_MODULE_IDENTITY, {
  key: "widget:proof",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    intro: definePhiMessageLabel("Confirm that it is you before this is set up."),
    renew_intro: definePhiMessageLabel("Confirm that it is you before new recovery codes are made."),
    password: "Current password",
    confirm_password: "Confirm with password",
    code: "Authenticator code",
    confirm_code: "Confirm with code",
    confirm_passkey: "Confirm with a passkey",
    passkey_unsupported: definePhiMessageLabel(
      "Only a passkey can confirm this, and this browser cannot use one here. Use a browser or device that can.",
    ),
    wrong_password: definePhiMessageLabel("The password was not accepted."),
    wrong_factor: definePhiMessageLabel("The code or passkey was not accepted."),
    too_many_wait: definePhiMessageLabel("Too many attempts. Try again in %1 seconds."),
    too_many: definePhiMessageLabel("Too many attempts. Try again later."),
    sign_in_needed: definePhiMessageLabel("Sign in again, then set this up right away."),
    sign_in: "Sign in again",
    sign_out_failed: definePhiMessageLabel("Signing out did not work. Try again."),
    password_change_needed: definePhiMessageLabel("Change your password first, then set this up."),
    change_password: "Change password",
    failed: definePhiMessageLabel("That did not work. Try again."),
  },
});

export async function getPhiAuthProofLabels(options: PhiGlobalTranslatorOptions): Promise<PhiAuthProofLabels> {
  const [labels, workflow] = await Promise.all([
    getPhiLabelSet(options, PHI_AUTH_PROOF_LABEL_SET),
    getPhiAuthWorkflowBodyLabels(options),
  ]);
  return {
    intro: labels.intro,
    renewIntro: labels.renew_intro,
    password: labels.password,
    confirmPassword: labels.confirm_password,
    code: labels.code,
    confirmCode: labels.confirm_code,
    confirmPasskey: labels.confirm_passkey,
    passkeyUnsupported: labels.passkey_unsupported,
    wrongPassword: labels.wrong_password,
    wrongFactor: labels.wrong_factor,
    tooManyWait: labels.too_many_wait,
    tooMany: labels.too_many,
    signInNeeded: labels.sign_in_needed,
    signIn: labels.sign_in,
    signOutFailed: labels.sign_out_failed,
    passwordChangeNeeded: labels.password_change_needed,
    changePassword: labels.change_password,
    failed: labels.failed,
    passkeyErrors: workflow.passkey.errors,
  };
}
