// @vitest-environment happy-dom

import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../../types/signals";
import { PhiAuthMethodsWidgetClient } from "./client";

const fixture = vi.hoisted(() => ({
  emitter: vi.fn(), get: vi.fn(), assertion: vi.fn(), prepare: vi.fn(), request: vi.fn(), verify: vi.fn(),
  click: null as null | (() => void),
  button: null as null | { loading: boolean },
  alert: null as null | string,
  listen: null as null | ((signal: unknown) => void),
  filter: null as null | { scopes?: string[] },
}));
vi.mock("../../../../../components/runtime/runtime-page-condition-state", () => ({
  usePhiRuntimePageConditionState: () => ({ query: {}, path: "/login" }),
}));
vi.mock("../../../../../components/runtime/runtime-signal-bus", () => ({
  createPhiSignalCorrelationId: () => "fixture",
  usePhiSignalListener: (handler: (signal: unknown) => void, filter: { scopes?: string[] }) => {
    fixture.listen = handler;
    fixture.filter = filter;
  },
}));
vi.mock("../../../../../components/runtime/runtime-signal-identity", () => ({
  usePhiSignalIdentity: () => ({ sender: "fixture", receiver: "fixture" }),
  usePhiSignalEmitter: () => fixture.emitter,
  emitPhiSignalCapability: vi.fn(),
}));
vi.mock("../../webauthn-support", () => ({ usePhiWebAuthnSupported: () => true }));
vi.mock("../../webauthn", () => ({
  PhiWebAuthnError: class extends Error {},
  isPhiPasskeyAutofillAvailable: async () => true,
  getPhiPasskeyAssertion: fixture.assertion,
}));
vi.mock("../../passkey-ceremony", async () => {
  const actual = await vi.importActual<typeof import("../../passkey-ceremony")>("../../passkey-ceremony");
  return {
    PhiPasskeyCeremonyError: actual.PhiPasskeyCeremonyError,
    PHI_PASSKEY_OPTIONS_FRESH_MS: actual.PHI_PASSKEY_OPTIONS_FRESH_MS,
    PHI_PASSKEY_SUGGESTION_RELEASE_MS: actual.PHI_PASSKEY_SUGGESTION_RELEASE_MS,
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
  signalRoutes: {
    emits: [],
    listens: [{ routeKey: "busy", capabilityId: "busy", scope: "area", channel: "busy", action: "change" }],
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
    // The limit is the ceremony helper's, so the prompt runs through the real one.
    const ceremony = await vi.importActual<typeof import("../../passkey-ceremony")>("../../passkey-ceremony");
    fixture.get.mockImplementationOnce(ceremony.getPhiPasskeyCredential);
    fixture.assertion.mockImplementationOnce((_o: unknown, input: { signal: AbortSignal }) => new Promise((_, reject) => {
      input.signal.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    await mount();
    await act(async () => { fixture.click?.(); });
    await settle();
    expect(fixture.button?.loading).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(fixture.button?.loading).toBe(false);
    expect(fixture.alert).toBe("Cancelled");
  });
});

describe("the passkey button beside a suggestion that never ends", () => {
  it("opens the prompt after the bound, and gives it up when the Widget goes", async () => {
    // The default `get` ignores its signal, as the browser that never lets go does.
    await mount();
    await act(async () => { fixture.click?.(); });
    await settle();
    expect(fixture.get).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(fixture.get).toHaveBeenCalledTimes(2);
    const signal = fixture.get.mock.calls[1][2].signal as AbortSignal;
    expect(signal.aborted).toBe(false);
    await act(async () => root.render(null));
    expect(signal.aborted).toBe(true);
  });
});

describe("the passkey waiting in the email field", () => {
  /** The signal the suggestion's own request was started with. */
  const waitingSignal = () => fixture.get.mock.calls.at(-1)![2].signal as AbortSignal;
  const send = (signal: Record<string, unknown>) => act(async () => {
    fixture.listen?.({ receiver: "fixture", ...signal });
  });
  const statement = (awaitingCredentials: boolean, complete = false) => send({
    channel: "condition",
    action: "change",
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
    value: { state: { awaitingCredentials, complete } },
  });

  it("is given up while the password goes in, on a Page as in an Overlay", async () => {
    await mount();
    // A Page's Widget is registered in "page"; a scope filter would drop what the Form sends it.
    expect(fixture.filter?.scopes).toBeUndefined();
    const first = waitingSignal();
    await send({ channel: "busy", action: "change", value: true });
    expect(first.aborted).toBe(true);
    await send({ channel: "busy", action: "change", value: false });
    await settle();
    expect(fixture.get).toHaveBeenCalledTimes(2);
    expect(fixture.alert).toBeNull();
  });

  it("is given up once signing in is complete, and not offered while the way on loads", async () => {
    await mount();
    const first = waitingSignal();
    // The second step's answer: credentials read as awaited again, and the workflow is complete.
    await statement(true, true);
    expect(first.aborted).toBe(true);
    await send({ channel: "busy", action: "change", value: true });
    await send({ channel: "busy", action: "change", value: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(4 * 60_000); });
    expect(fixture.get).toHaveBeenCalledTimes(1);
    expect(fixture.prepare).toHaveBeenCalledTimes(1);
  });

  it("is given up once signing in left its first step, and not offered during it", async () => {
    await mount();
    const first = waitingSignal();
    await statement(false);
    expect(first.aborted).toBe(true);
    await send({ channel: "busy", action: "change", value: true });
    await send({ channel: "busy", action: "change", value: false });
    await settle();
    expect(fixture.get).toHaveBeenCalledTimes(1);
    await statement(true);
    await settle();
    expect(fixture.get).toHaveBeenCalledTimes(2);
  });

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
