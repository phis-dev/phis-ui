/*
 * A passkey's registration as the Form carries it and as Core takes it.
 *
 * The browser's answer to `navigator.credentials.create()` is an object (`RegistrationResponseJSON`), and
 * a Form field holds a string: the passkey enrolment Widget hands it to the registration Form's hidden
 * `response` field as JSON text, and the Form relay turns it back into the object Core's
 * `account/passkeys/register/verify` reads. The same pairing as the factor policy's grace day, which the
 * Form holds as a day and Core as an instant (`shapePhiAuthFactorPolicyBody`).
 */

import { isPhiRecord } from "./is-record";

/** The handler whose submitted values are shaped here. */
export const PHI_AUTH_PASSKEY_REGISTER_HANDLER_KEY = "auth.passkey.register";

/** The Form's values with `response` read from its JSON text; an unreadable one is refused. */
export function shapePhiAuthPasskeyRegistrationBody(
  body: Record<string, unknown>,
): { body: Record<string, unknown> } | { error: string } {
  const text = body.response;
  if (typeof text !== "string" || !text.trim()) {
    return { error: "The passkey registration carries no response." };
  }
  let response: unknown;
  try {
    response = JSON.parse(text);
  } catch {
    return { error: "The passkey registration's response is not JSON." };
  }
  if (!isPhiRecord(response)) {
    return { error: "The passkey registration's response is not an object." };
  }
  return { body: { ...body, response } };
}
