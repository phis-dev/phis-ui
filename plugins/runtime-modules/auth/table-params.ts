/**
 * The words the Auth Module's Table Providers write into what they answer, handed over by the Page in the
 * reader's language as binding params: a Provider Client runs in the browser and has no Label Set of its
 * own. Each Provider reads only its own keys and keeps an English sentence for a param that is missing.
 */
export const PHI_AUTH_TABLE_PARAM_KEYS = {
  /** Sessions: "%1 on %2", the browser on the operating system. */
  deviceTemplate: "deviceTemplate",
  /** Sessions: what ending every other session says, "%1" the number ended. */
  revokedOthersText: "revokedOthersText",
  /** Passkeys: Core's `409 last_required_factor`. */
  lastRequiredFactorText: "lastRequiredFactorText",
  /** Passkeys: Core's `409 last_sign_in_method`. */
  lastSignInMethodText: "lastSignInMethodText",
  /** Passkeys: any other refusal of a removal. */
  removeFailedText: "removeFailedText",
  /** Recovery codes: "Code %1", the code's position in its set. */
  codeTemplate: "codeTemplate",
} as const;

export function readPhiAuthTableParamText(
  params: Record<string, unknown> | undefined,
  key: string,
  fallback: string,
): string {
  const value = params?.[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}
