import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../gateway/tr";
import { definePhiLabelSet, definePhiMessageLabel, getPhiLabelSet } from "../../../gateway/label-set";
import type { PhiAuthWorkflowBodyLabels } from "../label-types/auth-workflow";

/**
 * What the second-factor body says.
 *
 * One set for both callers -- the sign-in step and the App settings surface -- because they render the
 * same component and a second set would be two places to keep one wording in. Sentences and captions
 * are kept apart the way the security set keeps them: `definePhiMessageLabel` for what the Widget says,
 * a plain string for what it labels.
 *
 * The enrolment intro says what to do rather than why it is being asked, which is the one wording that
 * cannot be shared any other way: for a sign-in the factor is required, and in Settings it is a choice.
 */
const PHI_AUTH_WORKFLOW_BODY_LABEL_SET = definePhiLabelSet({
  key: "widget:auth-workflow",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    error_setup_failed: definePhiMessageLabel("Authenticator setup could not be started."),
    error_verify_failed: definePhiMessageLabel("Authentication code could not be verified."),
    recovery_title: definePhiMessageLabel("Authenticator configured"),
    recovery_description: definePhiMessageLabel(
      "Save these recovery codes now. They are shown only once.",
    ),
    recovery_replaced: definePhiMessageLabel("Any earlier recovery codes no longer work."),
    recovery_acknowledge: "I saved the recovery codes",
    enroll_title: definePhiMessageLabel("Set up an authenticator app"),
    enroll_intro: definePhiMessageLabel(
      "Scan the code below with your authenticator app, then enter the six-digit code it shows.",
    ),
    enroll_start: "Start setup",
    enroll_code_aria_label: "Authenticator code",
    challenge_title: definePhiMessageLabel("Two-factor authentication"),
    challenge_code_placeholder: "6-digit code",
    challenge_recovery_placeholder: "Recovery code",
    challenge_use_recovery: "Use a recovery code",
    challenge_use_authenticator: "Use authenticator code",
    verify: "Verify and continue",
    start_over: "Sign in as someone else",
    error_sign_out_failed: definePhiMessageLabel("Could not sign out."),
    passkey_use: "Use a passkey",
    passkey_set_up: "Set up a passkey",
    passkey_choose_title: definePhiMessageLabel("Set up a second factor"),
    passkey_choose_intro: definePhiMessageLabel(
      "This site confirms every sign-in with a second step. Choose how you want to confirm yours.",
    ),
    passkey_waiting: definePhiMessageLabel("Confirm with your device or password manager."),
    passkey_created: definePhiMessageLabel("Passkey created. Give it a name you will recognise, then save it."),
    passkey_added: definePhiMessageLabel("Passkey added"),
    passkey_retry: "Try again",
    passkey_error_unsupported: definePhiMessageLabel("This browser cannot use passkeys."),
    passkey_error_address: definePhiMessageLabel("Passkeys can't be used on this address. Open the site at its main address and try again."),
    passkey_error_cancelled: definePhiMessageLabel("The passkey prompt was closed. Try again."),
    passkey_error_exists: definePhiMessageLabel("This device already holds a passkey for this account."),
    passkey_error_unknown: definePhiMessageLabel("This passkey is not registered for this account."),
    passkey_error_other_address: definePhiMessageLabel("This passkey was registered for another address of this site."),
    passkey_error_expired: definePhiMessageLabel("The request expired. Try again."),
    passkey_error_failed: definePhiMessageLabel("The passkey could not be used."),
    email_title: "Email code",
    email_sent_to: definePhiMessageLabel("We sent a code to %1."),
    email_resend: "Send a new code",
    email_resend_wait: definePhiMessageLabel("You can ask for a new code in %1 seconds."),
    email_not_sent: definePhiMessageLabel("The code could not be sent. Try again in a moment."),
    email_wrong_code: definePhiMessageLabel("The code is not correct."),
    email_expired: definePhiMessageLabel("This code is no longer valid. Ask for a new one."),
    email_too_many: definePhiMessageLabel("Too many attempts. Try again later."),
    email_set_up: "Get codes by email",
    email_added: definePhiMessageLabel("Email code turned on"),
    strong_factor_title: definePhiMessageLabel("This site asks for an authenticator app or a passkey."),
    sign_in_too_long: definePhiMessageLabel("This sign-in took too long. Sign in again."),
  },
});

export async function getPhiAuthWorkflowBodyLabels(
  options: PhiGlobalTranslatorOptions,
): Promise<PhiAuthWorkflowBodyLabels> {
  const labels = await getPhiLabelSet(options, PHI_AUTH_WORKFLOW_BODY_LABEL_SET);
  return {
    errors: {
      setupFailed: labels.error_setup_failed,
      verifyFailed: labels.error_verify_failed,
      signOutFailed: labels.error_sign_out_failed,
    },
    recovery: {
      title: labels.recovery_title,
      description: labels.recovery_description,
      replaced: labels.recovery_replaced,
      acknowledge: labels.recovery_acknowledge,
    },
    enroll: {
      title: labels.enroll_title,
      intro: labels.enroll_intro,
      start: labels.enroll_start,
      codeAriaLabel: labels.enroll_code_aria_label,
    },
    challenge: {
      title: labels.challenge_title,
      codePlaceholder: labels.challenge_code_placeholder,
      recoveryPlaceholder: labels.challenge_recovery_placeholder,
      useRecovery: labels.challenge_use_recovery,
      useAuthenticator: labels.challenge_use_authenticator,
    },
    verify: labels.verify,
    startOver: labels.start_over,
    email: {
      title: labels.email_title,
      sentTo: labels.email_sent_to,
      resend: labels.email_resend,
      resendWait: labels.email_resend_wait,
      notSent: labels.email_not_sent,
      wrongCode: labels.email_wrong_code,
      expired: labels.email_expired,
      tooMany: labels.email_too_many,
      setUp: labels.email_set_up,
      added: labels.email_added,
    },
    strongFactorTitle: labels.strong_factor_title,
    signInTooLong: labels.sign_in_too_long,
    passkey: {
      use: labels.passkey_use,
      setUp: labels.passkey_set_up,
      chooseTitle: labels.passkey_choose_title,
      chooseIntro: labels.passkey_choose_intro,
      waiting: labels.passkey_waiting,
      created: labels.passkey_created,
      added: labels.passkey_added,
      retry: labels.passkey_retry,
      errors: {
        unsupported: labels.passkey_error_unsupported,
        address: labels.passkey_error_address,
        cancelled: labels.passkey_error_cancelled,
        exists: labels.passkey_error_exists,
        unknown: labels.passkey_error_unknown,
        otherAddress: labels.passkey_error_other_address,
        expired: labels.passkey_error_expired,
        failed: labels.passkey_error_failed,
      },
    },
  };
}
