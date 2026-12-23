/*
 * A password reset's passkey proof as the Form carries it and as Core takes it: the proof field holds the
 * browser's `AuthenticationResponseJSON` as JSON text, Core's `password/reset/confirm` reads the object, and
 * reads no `passkey` at all where the Form holds none.
 */

import { isPhiRecord } from "./is-record";

export const PHI_AUTH_RESET_CONFIRM_HANDLER_KEY = "auth.reset-password.confirm";

export function shapePhiAuthResetConfirmBody(
  body: Record<string, unknown>,
): { body: Record<string, unknown> } | { error: string } {
  const { passkey: text, ...rest } = body;
  if (typeof text !== "string" || !text.trim()) {
    return { body: rest };
  }
  let passkey: unknown;
  try {
    passkey = JSON.parse(text);
  } catch {
    return { error: "The passkey proof is not JSON." };
  }
  if (!isPhiRecord(passkey)) {
    return { error: "The passkey proof is not an object." };
  }
  return { body: { ...rest, passkey } };
}
