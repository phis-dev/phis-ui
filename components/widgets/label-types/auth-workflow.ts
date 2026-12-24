/**
 * What the second-factor body says, in the language it is read in.
 *
 * It said all of it in hard-coded English, which was noticed the moment the body stopped taking a whole
 * workflow: one sentence had been written for a sign-in that could not continue without a factor, and
 * the App settings surface showed it to people who were adding an authenticator because they wanted one.
 * A shared component with literal copy tells whichever caller it has least in common with the wrong
 * thing, and it does so in one language.
 *
 * Grouped by the three things this body can be: reporting recovery codes, setting a device up, and
 * asking for a code. `verify` is shared because the button says the same thing in two of them.
 */
export type PhiAuthWorkflowBodyLabels = {
  errors: {
    setupFailed: string;
    verifyFailed: string;
    signOutFailed: string;
  };
  /** Shown once a device is confirmed and the account has codes to keep. */
  recovery: {
    title: string;
    description: string;
    /** Said after an authenticator app, whose codes replace every earlier set. */
    replaced: string;
    acknowledge: string;
  };
  enroll: {
    title: string;
    intro: string;
    start: string;
    codeAriaLabel: string;
  };
  challenge: {
    title: string;
    codePlaceholder: string;
    recoveryPlaceholder: string;
    useRecovery: string;
    useAuthenticator: string;
  };
  verify: string;
  /** The way out of a sign-in that waits for its second factor. */
  startOver: string;
  /** A code sent by email as the second factor: asked for, or set up. */
  email: {
    title: string;
    /** "%1" is the masked address. */
    sentTo: string;
    resend: string;
    /** "%1" is the number of seconds to wait. */
    resendWait: string;
    notSent: string;
    wrongCode: string;
    expired: string;
    tooMany: string;
    setUp: string;
    /** The recovery codes' title after the email code was turned on. */
    added: string;
  };
  /** The set-up's title where an email code does not do. */
  strongFactorTitle: string;
  /** A sign-in that waited for its second step longer than Core holds it. */
  signInTooLong: string;
  /** A passkey as the second factor: asked for, or set up while a sign-in waits for one. */
  passkey: {
    use: string;
    setUp: string;
    /** The enrolment's first view where both an authenticator app and a passkey may be set up. */
    chooseTitle: string;
    chooseIntro: string;
    /** Shown while the browser's own prompt is open. */
    waiting: string;
    /** Shown once the browser made one and the name Form waits beside it. */
    created: string;
    /** The recovery codes' title after the account's first passkey. */
    added: string;
    retry: string;
    errors: PhiAuthPasskeyMessages;
  };
};

/**
 * Why a passkey did not go through, in words: the browser's side (`unsupported`, `address` for a refused relying party or origin, `cancelled`, `exists`)
 * and Core's refusals by their `code` (`unknown` is `credential_unknown`, `otherAddress`
 * `relying_party_changed`, `expired` `challenge_invalid`); `failed` for everything else.
 */
export type PhiAuthPasskeyMessages = {
  unsupported: string;
  address: string;
  cancelled: string;
  exists: string;
  unknown: string;
  otherAddress: string;
  expired: string;
  failed: string;
};
