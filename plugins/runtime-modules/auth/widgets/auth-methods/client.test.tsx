// @vitest-environment happy-dom

import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhiAuthMethodsWidgetClient } from "./client";

const fixture = vi.hoisted(() => ({
  emitter: vi.fn(), get: vi.fn(), prepare: vi.fn(), request: vi.fn(), verify: vi.fn(),
  click: null as null | (() => void),
  button: null as null | { loading: boolean },
  alert: null as null | string,
}));
vi.mock("../../../../../components/runtime/runtime-page-condition-state", () => ({
  usePhiRuntimePageConditionState: () => ({ query: {}, path: "/login" }),
}));
vi.mock("../../../../../components/runtime/runtime-signal-bus", () => ({
  createPhiSignalCorrelationId: () => "fixture",
  usePhiSignalListener: () => undefined,
}));
vi.mock("../../../../../components/runtime/runtime-signal-identity", () => ({
  usePhiSignalIdentity: () => ({ sender: "fixture", receiver: "fixture" }),
  usePhiSignalEmitter: () => fixture.emitter,
  emitPhiSignalCapability: vi.fn(),
}));
vi.mock("../../webauthn-support", () => ({ usePhiWebAuthnSupported: () => true }));
vi.mock("../../webauthn", () => ({ isPhiPasskeyAutofillAvailable: async () => true }));
vi.mock("../../passkey-ceremony", async () => {
  const actual = await vi.importActual<typeof import("../../passkey-ceremony")>("../../passkey-ceremony");
  return {
    PhiPasskeyCeremonyError: actual.PhiPasskeyCeremonyError,
    PHI_PASSKEY_OPTIONS_FRESH_MS: actual.PHI_PASSKEY_OPTIONS_FRESH_MS,
    getPhiPasskeyCredential: fixture.get,
    preparePhiPasskeyOptions: fixture.prepare,
    readFreshPhiPasskeyOptions: (prepared: { options: unknown } | null) => prepared?.options ?? null,
    requestPhiPasskeyOptions: fixture.request,
    verifyPhiPasskeyCredential: fixture.verify,
  };
});
vi.mock("../../../../../components/controls/phi-alert-control", () => ({
  PhiAlertControl: ({ title }: { title: string }) => { fixture.alert = title; return null; },
}));
vi.mock("../../../../../components/controls/phi-button-control", () => ({
  PhiButtonControl: ({ onClick, loading }: { onClick: () => void; loading: boolean }) => {
    fixture.click = onClick;
    fixture.button = { loading };
    return null;
  },
}));
vi.mock("../../../../../components/controls/phi-divider-control", () => ({ PhiDividerControl: () => null }));
vi.mock("../../../../../components/controls/phi-flex-control", () => ({ PhiFlexControl: ({ children }: { children: ReactNode }) => children }));
vi.mock("../../../../../components/shell/phi-icon", () => ({ PhiIcon: () => null }));

const errors = { cancelled: "Cancelled", failed: "Failed" };
const props = {
  methods: [],
  passkey: { methodKey: "passkey", startPath: "/start", label: "Passkey" },
  withSeparator: false,
  labels: {
    separator: "or", failed: "failed", unavailable: "unavailable",
    passkey: { signIn: "Sign in", disabled: "d", tooManyAttempts: "t", accountDisabled: "a", errors },
  },
} as unknown as Parameters<typeof PhiAuthMethodsWidgetClient>[0];

let root: Root;
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Object.values(fixture).forEach((value) => typeof value === "function" && "mockReset" in value && value.mockReset());
  fixture.get.mockImplementation(() => new Promise(() => undefined));
  fixture.alert = null;
  fixture.button = null;
  fixture.prepare.mockResolvedValue({ options: { challenge: "c" }, preparedAt: Date.now() });
  root = createRoot(document.createElement("div"));
});
const mount = async () => {
  await act(async () => { root.render(createElement(PhiAuthMethodsWidgetClient, props)); });
  await settle();
};
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

describe("the passkey button", () => {
  it("waits for the conditional request to settle before it opens the prompt", async () => {
    let finishConditional!: () => void;
    fixture.get.mockImplementationOnce((_o, _m, input: { signal: AbortSignal }) => new Promise((_, reject) => {
      input.signal.addEventListener("abort", () => { finishConditional = () => reject(new Error("aborted")); });
    }));
    fixture.get.mockImplementationOnce(() => new Promise(() => undefined));
    await mount();
    expect(fixture.get).toHaveBeenCalledTimes(1);
    await act(async () => { fixture.click?.(); });
    await settle();
    expect(fixture.get).toHaveBeenCalledTimes(1);
    await act(async () => finishConditional());
    await settle();
    expect(fixture.get).toHaveBeenCalledTimes(2);
    expect(fixture.get.mock.calls[1][2]).not.toHaveProperty("conditional");
  });

  it("gives up a prompt the browser never answers after the timeout", async () => {
    fixture.get.mockImplementationOnce((_o, _m, input: { signal: AbortSignal }) => new Promise((_, reject) => {
      input.signal.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    fixture.get.mockImplementationOnce(() => new Promise(() => undefined));
    await mount();
    await act(async () => { fixture.click?.(); });
    await settle();
    expect(fixture.button?.loading).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(fixture.button?.loading).toBe(false);
    expect(fixture.alert).toBe("Cancelled");
  });
});

describe("the passkey waiting in the email field", () => {
  it("is asked for anew before its challenge gets too old", async () => {
    await mount();
    expect(fixture.prepare).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(4 * 60_000); });
    await settle();
    expect(fixture.prepare).toHaveBeenCalledTimes(2);
    expect(fixture.get).toHaveBeenCalledTimes(2);
  });

  it("is asked for anew after Core did not take the picked one", async () => {
    fixture.get.mockImplementationOnce(async () => ({ id: "c" }));
    fixture.verify.mockRejectedValueOnce(new Error("expired"));
    await mount();
    await settle();
    expect(fixture.alert).toBe("expired");
    expect(fixture.prepare).toHaveBeenCalledTimes(2);
  });
});
