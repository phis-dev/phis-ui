"use client";

/**
 * The browser half of a passkey ceremony, between the JSON Core speaks and the buffers WebAuthn takes.
 *
 * Core answers `PublicKeyCredentialCreationOptionsJSON` and `PublicKeyCredentialRequestOptionsJSON` and
 * reads `RegistrationResponseJSON` and `AuthenticationResponseJSON` back. A browser that has the
 * standard's own converters (`PublicKeyCredential.parseCreationOptionsFromJSON`, `parseRequestOptionsFromJSON`,
 * `credential.toJSON()`) uses them; one that lacks them gets the same conversion written out here --
 * base64url to an `ArrayBuffer` for the challenge, the user handle and the credential ids, and back for
 * what the authenticator signed. No dependency: the conversion is these few fields.
 *
 * Loaded only where a ceremony runs (`import()` from the Widgets that start one), never with a Page.
 */

import { isPhiRecord } from "../../../helpers/is-record";

type JsonRecord = Record<string, unknown>;

/** Why a ceremony ended without a credential, in the words the callers draw a message from. */
export type PhiWebAuthnFailure =
  /** The person closed the browser's prompt, or let it time out: nothing to report but "try again". */
  | "cancelled"
  /** This authenticator already holds a passkey of this account (`excludeCredentials`). */
  | "exists"
  /** No WebAuthn here (the browser or authenticator cannot do it). */
  | "unsupported"
  /** The browser refused this address: an insecure origin, or a relying party that does not match it. */
  | "address"
  /** Aborted by the page itself: a conditional request given up for the password Form. */
  | "aborted"
  | "failed";

export class PhiWebAuthnError extends Error {
  readonly failure: PhiWebAuthnFailure;

  constructor(failure: PhiWebAuthnFailure, options?: ErrorOptions) {
    super(`WebAuthn ceremony ended: ${failure}.`, options);
    this.name = "PhiWebAuthnError";
    this.failure = failure;
  }
}

type PhiPublicKeyCredentialStatics = {
  parseCreationOptionsFromJSON?: (options: JsonRecord) => PublicKeyCredentialCreationOptions;
  parseRequestOptionsFromJSON?: (options: JsonRecord) => PublicKeyCredentialRequestOptions;
};

/** The standard's converters, where this browser has them. */
function readStatics(): PhiPublicKeyCredentialStatics {
  return ((globalThis as { PublicKeyCredential?: unknown }).PublicKeyCredential ?? {}) as PhiPublicKeyCredentialStatics;
}

export function decodePhiBase64Url(value: string): ArrayBuffer {
  const base64 = value.replace(/-/gu, "+").replace(/_/gu, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

export function encodePhiBase64Url(value: ArrayBuffer | ArrayBufferView): string {
  const bytes = value instanceof ArrayBuffer
    ? new Uint8Array(value)
    : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/gu, "-").replace(/\//gu, "_").replace(/=+$/u, "");
}

function readText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value) throw new Error(`Passkey options carry no ${field}.`);
  return value;
}

function decodeDescriptors(value: unknown): PublicKeyCredentialDescriptor[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter(isPhiRecord).map((descriptor) => ({
    ...(descriptor as unknown as PublicKeyCredentialDescriptor),
    id: decodePhiBase64Url(readText(descriptor.id, "credential id")),
  }));
}

/** The options Core answered for `navigator.credentials.create()`, as the browser takes them. */
export function readPhiPasskeyCreationOptions(options: unknown): PublicKeyCredentialCreationOptions {
  if (!isPhiRecord(options) || !isPhiRecord(options.user)) throw new Error("Passkey creation options are malformed.");
  const statics = readStatics();
  if (typeof statics.parseCreationOptionsFromJSON === "function") return statics.parseCreationOptionsFromJSON(options);
  const excludeCredentials = decodeDescriptors(options.excludeCredentials);
  return {
    ...(options as unknown as PublicKeyCredentialCreationOptions),
    challenge: decodePhiBase64Url(readText(options.challenge, "challenge")),
    user: {
      ...(options.user as unknown as PublicKeyCredentialUserEntity),
      id: decodePhiBase64Url(readText(options.user.id, "user id")),
    },
    ...(excludeCredentials ? { excludeCredentials } : {}),
  };
}

/** The options Core answered for `navigator.credentials.get()`, as the browser takes them. */
export function readPhiPasskeyRequestOptions(options: unknown): PublicKeyCredentialRequestOptions {
  if (!isPhiRecord(options)) throw new Error("Passkey request options are malformed.");
  const statics = readStatics();
  if (typeof statics.parseRequestOptionsFromJSON === "function") return statics.parseRequestOptionsFromJSON(options);
  const allowCredentials = decodeDescriptors(options.allowCredentials);
  return {
    ...(options as unknown as PublicKeyCredentialRequestOptions),
    challenge: decodePhiBase64Url(readText(options.challenge, "challenge")),
    ...(allowCredentials ? { allowCredentials } : {}),
  };
}

type PhiAttestationResponse = AuthenticatorAttestationResponse & {
  getTransports?: () => string[];
  getPublicKey?: () => ArrayBuffer | null;
  getPublicKeyAlgorithm?: () => number;
  getAuthenticatorData?: () => ArrayBuffer;
};

/** A credential as JSON: the standard's `toJSON()` where the browser has it, the same shape otherwise. */
export function serializePhiPasskeyCredential(credential: PublicKeyCredential): JsonRecord {
  const withJson = credential as PublicKeyCredential & { toJSON?: () => unknown };
  if (typeof withJson.toJSON === "function") {
    const json = withJson.toJSON();
    if (isPhiRecord(json)) return json;
  }
  const response = credential.response;
  const common = {
    id: credential.id,
    rawId: encodePhiBase64Url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? null,
    clientExtensionResults: credential.getClientExtensionResults(),
  };
  if ("attestationObject" in response) {
    const attestation = response as PhiAttestationResponse;
    const publicKey = attestation.getPublicKey?.() ?? null;
    return {
      ...common,
      response: {
        clientDataJSON: encodePhiBase64Url(attestation.clientDataJSON),
        attestationObject: encodePhiBase64Url(attestation.attestationObject),
        transports: attestation.getTransports?.() ?? [],
        ...(attestation.getAuthenticatorData ? { authenticatorData: encodePhiBase64Url(attestation.getAuthenticatorData()) } : {}),
        ...(publicKey ? { publicKey: encodePhiBase64Url(publicKey) } : {}),
        ...(attestation.getPublicKeyAlgorithm ? { publicKeyAlgorithm: attestation.getPublicKeyAlgorithm() } : {}),
      },
    };
  }
  const assertion = response as AuthenticatorAssertionResponse;
  return {
    ...common,
    response: {
      clientDataJSON: encodePhiBase64Url(assertion.clientDataJSON),
      authenticatorData: encodePhiBase64Url(assertion.authenticatorData),
      signature: encodePhiBase64Url(assertion.signature),
      ...(assertion.userHandle ? { userHandle: encodePhiBase64Url(assertion.userHandle) } : {}),
    },
  };
}

function readFailure(error: unknown, signal?: AbortSignal): PhiWebAuthnFailure {
  if (signal?.aborted) return "aborted";
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "AbortError") return "aborted";
  // The prompt closed, timed out, or the browser refused without a gesture: all ask for another try.
  if (name === "NotAllowedError") return "cancelled";
  if (name === "InvalidStateError") return "exists";
  if (name === "NotSupportedError") return "unsupported";
  if (name === "SecurityError") return "address";
  return "failed";
}

function requireWebAuthn() {
  if (typeof window === "undefined" || typeof window.PublicKeyCredential !== "function" || !navigator.credentials) {
    throw new PhiWebAuthnError("unsupported");
  }
}

/*
 * The browser holds one WebAuthn request at a time and refuses a second ("A request is already pending").
 * The one that waits unasked -- the suggestion in the username field -- therefore gives way to every
 * other: it is aborted, and has let go, before a prompt opens; and none starts while a prompt is open.
 * Said here because only this module asks the browser.
 */
let autofill: { controller: AbortController; done: Promise<unknown> } | null = null;
let prompts = 0;

async function giveUpAutofill() {
  const waiting = autofill;
  if (!waiting) return;
  waiting.controller.abort();
  await waiting.done.catch(() => undefined);
}

/** Runs a ceremony that opens the browser's own prompt. */
async function prompt(ask: () => Promise<Credential | null>) {
  prompts += 1;
  try {
    // Without a request waiting, the browser is asked within the click itself (Safari may insist).
    if (autofill) await giveUpAutofill();
    return await ask();
  } finally {
    prompts -= 1;
  }
}

/** Creates a passkey from Core's creation options and answers it as `RegistrationResponseJSON`. */
export async function createPhiPasskey(options: unknown, signal?: AbortSignal): Promise<JsonRecord> {
  requireWebAuthn();
  let credential: Credential | null;
  try {
    const publicKey = readPhiPasskeyCreationOptions(options);
    credential = await prompt(() => navigator.credentials.create({ publicKey, ...(signal ? { signal } : {}) }));
  } catch (error) {
    throw new PhiWebAuthnError(readFailure(error, signal), { cause: error });
  }
  if (!(credential instanceof PublicKeyCredential)) throw new PhiWebAuthnError("cancelled");
  return serializePhiPasskeyCredential(credential);
}

/**
 * Asks for a passkey with Core's request options and answers it as `AuthenticationResponseJSON`.
 * `conditional` waits in the username field's suggestions instead of opening a prompt.
 */
export async function getPhiPasskeyAssertion(
  options: unknown,
  { signal, conditional = false }: { signal?: AbortSignal; conditional?: boolean } = {},
): Promise<JsonRecord> {
  requireWebAuthn();
  let credential: Credential | null;
  // A conditional request is given up by the caller or by the next prompt, whichever comes first.
  const own = conditional ? new AbortController() : null;
  const forward = () => own?.abort();
  const requestSignal = own?.signal ?? signal;
  try {
    const publicKey = readPhiPasskeyRequestOptions(options);
    if (own) {
      if (autofill) await giveUpAutofill();
      if (prompts > 0 || signal?.aborted) own.abort();
      else signal?.addEventListener("abort", forward, { once: true });
      if (own.signal.aborted) throw new PhiWebAuthnError("aborted");
      const done = navigator.credentials.get({
        publicKey,
        mediation: "conditional" as CredentialMediationRequirement,
        signal: own.signal,
      });
      const waiting = { controller: own, done };
      autofill = waiting;
      try {
        credential = await done;
      } finally {
        if (autofill === waiting) autofill = null;
        signal?.removeEventListener("abort", forward);
      }
    } else {
      credential = await prompt(() => navigator.credentials.get({ publicKey, ...(signal ? { signal } : {}) }));
    }
  } catch (error) {
    if (error instanceof PhiWebAuthnError) throw error;
    throw new PhiWebAuthnError(readFailure(error, requestSignal), { cause: error });
  }
  if (!(credential instanceof PublicKeyCredential)) throw new PhiWebAuthnError("cancelled");
  return serializePhiPasskeyCredential(credential);
}

/** Whether the browser offers passkeys in the username field's autofill (Conditional UI). */
export async function isPhiPasskeyAutofillAvailable(): Promise<boolean> {
  if (typeof window === "undefined" || typeof window.PublicKeyCredential !== "function") return false;
  const check = (PublicKeyCredential as unknown as { isConditionalMediationAvailable?: () => Promise<boolean> })
    .isConditionalMediationAvailable;
  if (typeof check !== "function") return false;
  try {
    return await check.call(PublicKeyCredential);
  } catch {
    return false;
  }
}
