// @vitest-environment happy-dom

import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PhiAuthProofLabels } from "./labels";
import { PhiAuthProofStep } from "./step";

const browser = vi.hoisted(() => ({ webAuthn: false }));

vi.mock("../webauthn-support", () => ({ usePhiWebAuthnSupported: () => browser.webAuthn }));
vi.mock("../passkey-ceremony", () => ({ preparePhiPasskeyOptions: () => new Promise(() => undefined) }));
vi.mock("../../../../components/controls/phi-alert-control", () => ({
  PhiAlertControl: ({ title }: { title: string }) => createElement("p", null, title),
}));
vi.mock("../../../../components/controls/phi-button-control", () => ({
  PhiButtonControl: ({ label }: { label: string }) => createElement("button", null, label),
}));
vi.mock("../../../../components/controls/phi-flex-control", () => ({
  PhiFlexControl: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../../../../components/controls/phi-otp-control", () => ({ PhiOtpControl: () => null }));
vi.mock("../../../../components/controls/phi-text-control", () => ({ PhiTextControl: () => null }));
vi.mock("../../../../components/controls/phi-typography-control", () => ({ PhiTypographyControl: () => null }));

const labels = { passkeyUnsupported: "no passkeys here", confirmPasskey: "confirm", passkeyErrors: {} } as PhiAuthProofLabels;
let root: Root | null = null;

async function draw(methods: Array<"passkey" | "password">) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root!.render(createElement(PhiAuthProofStep, {
    step: { kind: "proof", methods, problem: null }, labels, busy: false, onProof: () => undefined,
  })));
  return host.textContent ?? "";
}

describe("the proof step", () => {
  afterEach(async () => {
    await act(async () => root?.unmount());
    browser.webAuthn = false;
  });

  it("says why nothing can be done where only a passkey would do and the browser has none", async () => {
    expect(await draw(["passkey"])).toContain(labels.passkeyUnsupported);
  });

  it("says nothing of it where another method is offered", async () => {
    expect(await draw(["passkey", "password"])).not.toContain(labels.passkeyUnsupported);
  });

  it("offers the passkey where the browser can", async () => {
    browser.webAuthn = true;
    const text = await draw(["passkey"]);
    expect(text).toContain(labels.confirmPasskey);
    expect(text).not.toContain(labels.passkeyUnsupported);
  });
});
