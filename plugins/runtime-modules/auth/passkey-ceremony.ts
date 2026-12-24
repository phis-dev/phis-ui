"use client";

import { requestPhiJson } from "../../../helpers/client-json-request";
import type { PhiAuthPasskeyMessages } from "../../../components/widgets/label-types/auth-workflow";
import type { PhiWebAuthnFailure } from "./webauthn";

/**
 * A passkey ceremony against Core's routes, as the Auth Widgets run it: ask Core for options, hand them to
 * the browser, and return what the browser made. What happens to the answer -- a sign-in completed, a
 * Form handed the credential -- is the caller's.
 *
 * The WebAuthn half (`webauthn.ts`) is imported when a ceremony starts, so no Page carries it until
 * somebody asks for a passkey.
 */

type JsonRecord = Record<string, unknown>;

/** A ceremony that did not end with a credential: the sentence to show, from the caller's words. */
export class PhiPasskeyCeremonyError extends Error {
  /** `aborted`: the page gave it up itself (a conditional request for the password Form); show nothing. */
  readonly quiet: boolean;

  constructor(message: string, quiet = false) {
    super(message);
    this.name = "PhiPasskeyCeremonyError";
    this.quiet = quiet;
  }
}

/** Core's refusal `code`s (`passkeyErrorResponse`) in the reader's words; any other is `failed`. */
export function readPhiPasskeyRefusal(messages: PhiAuthPasskeyMessages, payload: unknown): string {
  const code = payload && typeof payload === "object" ? (payload as { code?: unknown }).code : null;
  switch (code) {
    case "credential_unknown":
    case "no_passkey":
      return messages.unknown;
    case "relying_party_changed":
      return messages.otherAddress;
    case "challenge_invalid":
      return messages.expired;
    case "credential_exists":
      return messages.exists;
    default:
      return messages.failed;
  }
}

function readBrowserFailure(messages: PhiAuthPasskeyMessages, failure: PhiWebAuthnFailure): PhiPasskeyCeremonyError {
  switch (failure) {
    case "aborted":
      return new PhiPasskeyCeremonyError(messages.cancelled, true);
    case "cancelled":
      return new PhiPasskeyCeremonyError(messages.cancelled);
    case "exists":
      return new PhiPasskeyCeremonyError(messages.exists);
    case "unsupported":
      return new PhiPasskeyCeremonyError(messages.unsupported);
    case "address":
      return new PhiPasskeyCeremonyError(messages.address);
    default:
      return new PhiPasskeyCeremonyError(messages.failed);
  }
}

/**
 * Asks Core for options at `optionsPath`; a refusal throws with the words `refusal` finds for it (the
 * login's own for a closed or busy door), else the passkey ones.
 */
export async function requestPhiPasskeyOptions(
  optionsPath: string,
  messages: PhiAuthPasskeyMessages,
  input: {
    body?: JsonRecord;
    refusal?: (payload: unknown, status: number) => string | null;
    signal?: AbortSignal;
  } = {},
): Promise<unknown> {
  const reply = await requestPhiJson<{ options?: unknown }>(optionsPath, {
    method: "POST",
    csrf: true,
    csrfUnavailableMessage: messages.failed,
    ...(input.signal ? { signal: input.signal } : {}),
    ...(input.body ? { body: input.body } : {}),
  });
  if (!reply.ok || !reply.payload?.options) {
    throw new PhiPasskeyCeremonyError(
      input.refusal?.(reply.payload, reply.status) ?? readPhiPasskeyRefusal(messages, reply.payload),
    );
  }
  return reply.payload.options;
}

/**
 * Options asked for ahead of the click that uses them.
 *
 * A browser may insist that the passkey prompt opens from the click itself (Safari does), and a round
 * trip to Core between the two can cost that. So a Widget that offers a passkey asks for the options as it
 * shows the button and uses them on the click; Core spends a challenge only when an answer to it arrives,
 * so unused options cost nothing, and they are good for five minutes. Older than four, they are asked for
 * again on the click.
 */
export type PhiPreparedPasskeyOptions = { options: unknown; preparedAt: number };

export const PHI_PASSKEY_OPTIONS_FRESH_MS = 4 * 60 * 1000;

export function readFreshPhiPasskeyOptions(prepared: PhiPreparedPasskeyOptions | null): unknown {
  return prepared && Date.now() - prepared.preparedAt < PHI_PASSKEY_OPTIONS_FRESH_MS ? prepared.options : null;
}

export async function preparePhiPasskeyOptions(
  ...args: Parameters<typeof requestPhiPasskeyOptions>
): Promise<PhiPreparedPasskeyOptions> {
  const [options] = await Promise.all([
    requestPhiPasskeyOptions(...args),
    // The browser half arrives with the options, so the click does not wait for it either.
    import("./webauthn"),
  ]);
  return { options, preparedAt: Date.now() };
}

/** Registers a passkey with the browser from Core's creation options; the credential as JSON. */
export async function createPhiPasskeyCredential(
  options: unknown,
  messages: PhiAuthPasskeyMessages,
): Promise<JsonRecord> {
  const webauthn = await import("./webauthn");
  try {
    return await webauthn.createPhiPasskey(options);
  } catch (error) {
    if (error instanceof webauthn.PhiWebAuthnError) throw readBrowserFailure(messages, error.failure);
    throw new PhiPasskeyCeremonyError(messages.failed);
  }
}

/** Asks the browser for a passkey with Core's request options; the assertion as JSON. */
export async function getPhiPasskeyCredential(
  options: unknown,
  messages: PhiAuthPasskeyMessages,
  input: { signal?: AbortSignal; conditional?: boolean } = {},
): Promise<JsonRecord> {
  const webauthn = await import("./webauthn");
  try {
    return await webauthn.getPhiPasskeyAssertion(options, input);
  } catch (error) {
    if (error instanceof webauthn.PhiWebAuthnError) throw readBrowserFailure(messages, error.failure);
    throw new PhiPasskeyCeremonyError(messages.failed);
  }
}

/**
 * Posts the browser's credential to `verifyPath` and answers Core's payload, or throws its refusal in
 * the caller's words.
 */
export async function verifyPhiPasskeyCredential<T extends JsonRecord>(
  verifyPath: string,
  body: JsonRecord,
  messages: PhiAuthPasskeyMessages,
  refusal?: (payload: unknown, status: number) => string | null,
): Promise<T> {
  const reply = await requestPhiJson<T>(verifyPath, {
    method: "POST",
    csrf: true,
    csrfUnavailableMessage: messages.failed,
    body,
  });
  if (!reply.ok || !reply.payload) {
    throw new PhiPasskeyCeremonyError(refusal?.(reply.payload, reply.status) ?? readPhiPasskeyRefusal(messages, reply.payload));
  }
  return reply.payload;
}
