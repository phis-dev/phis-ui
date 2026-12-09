"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether this browser can use passkeys here at all: WebAuthn present, and the page on an address it
 * allows (a secure context). Read after hydration -- the server cannot know, and a button drawn for the
 * server's guess would flash in or out -- so the first render answers `false` and the browser's answer
 * follows. Kept apart from `webauthn.ts`, which is only loaded when a ceremony runs.
 */
export function isPhiWebAuthnSupported(): boolean {
  return typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof window.PublicKeyCredential === "function" &&
    typeof navigator.credentials?.create === "function";
}

const subscribe = () => () => undefined;

export function usePhiWebAuthnSupported(): boolean {
  return useSyncExternalStore(subscribe, isPhiWebAuthnSupported, () => false);
}
