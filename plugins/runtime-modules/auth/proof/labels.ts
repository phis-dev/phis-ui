import type { PhiAuthPasskeyMessages } from "../../../../components/widgets/label-types/auth-workflow";

/** The words of the proof step (`PhiAuthProofStep`), resolved by the server half that shows it. */
export type PhiAuthProofLabels = {
  intro: string;
  /** In place of `intro` where new recovery codes are asked for: nothing is set up there. */
  renewIntro: string;
  password: string;
  confirmPassword: string;
  code: string;
  confirmCode: string;
  confirmPasskey: string;
  /** Said where only a passkey would do and this browser cannot use one. */
  passkeyUnsupported: string;
  wrongPassword: string;
  wrongFactor: string;
  /** "%1" is the number of seconds to wait. */
  tooManyWait: string;
  tooMany: string;
  signInNeeded: string;
  signIn: string;
  signOutFailed: string;
  passwordChangeNeeded: string;
  changePassword: string;
  failed: string;
  passkeyErrors: PhiAuthPasskeyMessages;
};
