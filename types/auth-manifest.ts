/**
 * What the Site says about signing in, before anybody tries.
 *
 * Which methods a Login offers is Site configuration, not viewer state, so it is known while the page
 * is being rendered. It lives here rather than beside the widget that draws it because the server
 * helper that reads it and the client component that uses it must agree on one shape, and a type in a
 * `"use client"` module would drag that module into the server graph to get it.
 */
export type PhiPublicAuthManifest = {
  version: 1;
  registrationMode: "disabled" | "invite-only" | "automatic";
  /** The shortest password the Site accepts. */
  passwordMinLength: number;
  methods: Array<{
    methodKey: string;
    stage: "primary" | "second-factor" | "step-up" | "recovery";
    label: string;
    icon?: string;
    startPath: string;
  }>;
};

/**
 * Where a Session stands in signing in: a second factor asked for, one to enrol, or nothing left to do.
 *
 * `complete` is a state and not an absence, which is the distinction the reader of this used to lose.
 * Core answers it for every signed-in viewer, so a reader that treats it as "no workflow" cannot tell
 * somebody who finished from somebody who never started.
 */
export type PhiAuthWorkflow = {
  state: "factor-enrollment-required" | "factor-challenge-required" | "complete";
  /**
   * The second-factor methods this state may be answered with, as Core lists them: every enabled one
   * while a factor is to be enrolled, the ones the person has while one is asked for, none once complete.
   */
  methodKeys: readonly PhiAuthSecondFactorMethodKey[];
  /** Whether a recovery code may stand in for the second factor on this Site. */
  recoveryCodes: boolean;
  next: string;
};

/** What answers a second-factor step: an authenticator app's code, a passkey, or a code sent by email. */
export type PhiAuthSecondFactorMethodKey = "totp" | "passkey" | "email-otp";
