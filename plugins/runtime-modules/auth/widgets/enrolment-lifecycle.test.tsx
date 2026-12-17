// @vitest-environment happy-dom

import { act, createElement, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import { PhiAuthTotpEnrolmentWidgetClient } from "./totp-enrolment/client";
import type { PhiAuthTotpEnrolmentWidgetConfig } from "./totp-enrolment/config";
import { PhiAuthPasskeyEnrolmentWidgetClient } from "./passkey-enrolment/client";

const fixture = vi.hoisted(() => ({
  request: vi.fn(), emit: vi.fn(), emitter: vi.fn(),
  options: vi.fn(), credential: vi.fn(),
  listener: null as null | ((signal: Record<string, unknown>) => void),
}));
vi.mock("../../../../helpers/client-json-request", () => ({ requestPhiJson: fixture.request, readPhiJsonError: () => "Setup failed" }));
vi.mock("../../../../components/runtime/runtime-signal-bus", () => ({
  createPhiSignalCorrelationId: () => "fixture-correlation",
  usePhiSignalListener: (listener: typeof fixture.listener) => { fixture.listener = listener; },
}));
vi.mock("../../../../components/runtime/runtime-signal-identity", () => ({
  usePhiSignalIdentity: () => ({ sender: "fixture", receiver: "fixture" }),
  usePhiSignalEmitter: () => fixture.emitter,
  emitPhiSignalCapability: fixture.emit,
}));
vi.mock("../webauthn-support", () => ({ isPhiWebAuthnSupported: () => true }));
vi.mock("../passkey-ceremony", () => ({
  readFreshPhiPasskeyOptions: () => null,
  requestPhiPasskeyOptions: fixture.options,
  createPhiPasskeyCredential: fixture.credential,
}));
// Only the lifecycle and its side effects are under test; the Controls do not need rendering.
vi.mock("../../../../components/controls/phi-alert-control", () => ({ PhiAlertControl: () => null }));
vi.mock("../../../../components/controls/phi-button-control", () => ({ PhiButtonControl: () => null }));
vi.mock("../../../../components/controls/phi-flex-control", () => ({ PhiFlexControl: ({ children }: { children: ReactNode }) => children }));
vi.mock("../../../../components/controls/phi-qr-code-control", () => ({ PhiQrCodeControl: () => null }));
vi.mock("../../../../components/controls/phi-skeleton-control", () => ({ PhiSkeletonControl: () => null }));
vi.mock("../../../../components/controls/phi-typography-control", () => ({ PhiTypographyControl: () => null }));
vi.mock("../recovery-code-list", () => ({ PhiAuthRecoveryCodeList: () => null }));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const enrollment = { factorId: "fixture/pending", manualKey: "fixture-only", otpauthUri: "fixture-only" };
const reply = { ok: true, payload: enrollment };
const totpConfig: PhiAuthTotpEnrolmentWidgetConfig = {
  view: "setup",
  signalRoutes: { emits: [], listens: [{ routeKey: "fixture-confirmed", capabilityId: "confirmed", receiver: "broadcast", scope: "page", channel: "submit", action: "activate", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult }] },
};
const totpLabels = { intro: "Scan", recoveryDescription: "Save", setupFailed: "Setup failed" };
const roots = new Set<Root>();
async function mount(node: ReactNode, strict = false) {
  const root = createRoot(document.createElement("div"));
  roots.add(root);
  await act(async () => { root.render(strict ? createElement(StrictMode, null, node) : node); });
  const close = async () => { await act(async () => root.unmount()); roots.delete(root); };
  return Object.assign(close, {
    rerender: async (next: ReactNode) => { await act(async () => root.render(next)); },
  });
}
const mountTotp = (strict = false) => mount(createElement(PhiAuthTotpEnrolmentWidgetClient, { config: totpConfig, labels: totpLabels }), strict);
const deletes = () => fixture.request.mock.calls.filter(([, options]) => options?.method === "DELETE");
const posts = () => fixture.request.mock.calls.filter(([, options]) => options?.method === "POST");
const flushTimers = () => act(async () => { await vi.runAllTimersAsync(); });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  fixture.request.mockReset();
  fixture.emit.mockReset();
  fixture.options.mockReset();
  fixture.credential.mockReset();
  fixture.listener = null;
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});
afterEach(async () => {
  for (const root of roots) await act(async () => root.unmount());
  roots.clear();
  await flushTimers();
  vi.useRealTimers();
});

function holdEnrollment() {
  const pending = deferred<typeof reply>();
  fixture.request.mockImplementation((_path, options) => options.method === "POST" ? pending.promise : Promise.resolve({ ok: true }));
  return pending;
}

describe("TOTP enrolment cleanup", () => {
  it("deletes a pending factor that arrives after the dialog closed and cleanup ran", async () => {
    const pending = holdEnrollment();
    const close = await mountTotp();
    await close();
    await flushTimers();
    await act(async () => pending.resolve(reply));
    await flushTimers();
    expect(deletes()).toEqual([["/api/auth/account/factors/fixture%2Fpending", { method: "DELETE", csrf: true }]]);
    expect(fixture.emit).not.toHaveBeenCalled();
  });

  it("deletes an already received pending factor when the dialog closes", async () => {
    const pending = holdEnrollment();
    const close = await mountTotp();
    await act(async () => pending.resolve(reply));
    expect(fixture.emit).toHaveBeenCalledTimes(1);
    expect(deletes()).toHaveLength(0);
    await close();
    await flushTimers();
    expect(deletes()).toHaveLength(1);
  });

  it("keeps a confirmed factor on close", async () => {
    const pending = holdEnrollment();
    const close = await mountTotp();
    await act(async () => pending.resolve(reply));
    await act(async () => fixture.listener?.({ receiver: "fixture", channel: "submit", action: "activate", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult, value: { ok: true, payload: {} } }));
    await close();
    await flushTimers();
    expect(deletes()).toHaveLength(0);
  });

  it("starts once in StrictMode and never deletes while the replayed effect is active", async () => {
    const pending = holdEnrollment();
    const close = await mountTotp(true);
    await flushTimers();
    await act(async () => pending.resolve(reply));
    await flushTimers();
    expect(posts()).toHaveLength(1);
    expect(deletes()).toHaveLength(0);
    expect(fixture.emit).toHaveBeenCalledTimes(1);
    await close();
    await flushTimers();
    expect(deletes()).toHaveLength(1);
  });

  it("starts a fresh enrollment on reopen without publishing the old dialog's answer", async () => {
    const first = holdEnrollment();
    const closeFirst = await mountTotp();
    await closeFirst();
    await flushTimers();
    const second = holdEnrollment();
    const closeSecond = await mountTotp();
    await act(async () => first.resolve(reply));
    await flushTimers();
    expect(deletes()).toHaveLength(1);
    expect(fixture.emit).not.toHaveBeenCalled();
    await act(async () => second.resolve({ ...reply, payload: { ...enrollment, factorId: "fixture-new" } }));
    expect(fixture.emit).toHaveBeenCalledTimes(1);
    await closeSecond();
    await flushTimers();
    expect(deletes()).toHaveLength(2);
  });

  it("invalidates an older cleanup already waiting when the setup effect returns", async () => {
    const pending = holdEnrollment();
    const close = await mountTotp();
    await close.rerender(createElement(PhiAuthTotpEnrolmentWidgetClient, {
      config: { ...totpConfig, view: "recovery-codes" }, labels: totpLabels,
    }));
    await flushTimers();
    await close.rerender(createElement(PhiAuthTotpEnrolmentWidgetClient, { config: totpConfig, labels: totpLabels }));
    await close();
    await flushTimers();
    await act(async () => pending.resolve(reply));
    await flushTimers();
    expect(posts()).toHaveLength(1);
    expect(deletes()).toHaveLength(1);
    expect(fixture.emit).not.toHaveBeenCalled();
  });

  it("handles a rejected enrollment after close without deleting anything", async () => {
    const pending = holdEnrollment();
    const close = await mountTotp();
    await close();
    await flushTimers();
    await act(async () => pending.reject(new Error("fixture rejection")));
    await flushTimers();
    expect(deletes()).toHaveLength(0);
    expect(fixture.emit).not.toHaveBeenCalled();
  });
});

const passkeyLabels = { waiting: "Waiting", created: "Created", retry: "Retry", errors: { unsupported: "Unsupported", address: "Address", cancelled: "Cancelled", exists: "Exists", unknown: "Unknown", otherAddress: "Other address", expired: "Expired", failed: "Failed" } };
const mountPasskey = (strict = false) => mount(createElement(PhiAuthPasskeyEnrolmentWidgetClient, { config: { signalRoutes: { emits: [], listens: [] } }, labels: passkeyLabels }), strict);
describe("passkey enrolment lifecycle", () => {
  it("does not start a browser ceremony if its options arrive after close", async () => {
    const pending = deferred<unknown>();
    fixture.options.mockReturnValue(pending.promise);
    const close = await mountPasskey();
    await close();
    await act(async () => pending.resolve({ challenge: "fixture" }));
    expect(fixture.credential).not.toHaveBeenCalled();
    expect(fixture.emit).not.toHaveBeenCalled();
  });

  it("does not publish a browser credential that arrives after close", async () => {
    const pending = deferred<unknown>();
    fixture.options.mockResolvedValue({ challenge: "fixture" });
    fixture.credential.mockReturnValue(pending.promise);
    const close = await mountPasskey();
    expect(fixture.credential).toHaveBeenCalledTimes(1);
    await close();
    await act(async () => pending.resolve({ id: "fixture-credential" }));
    expect(fixture.emit).not.toHaveBeenCalled();
  });

  it("starts one ceremony in StrictMode and publishes while active", async () => {
    const pending = deferred<unknown>();
    fixture.options.mockReturnValue(pending.promise);
    fixture.credential.mockResolvedValue({ id: "fixture-credential" });
    const close = await mountPasskey(true);
    await act(async () => pending.resolve({ challenge: "fixture" }));
    expect(fixture.options).toHaveBeenCalledTimes(1);
    expect(fixture.credential).toHaveBeenCalledTimes(1);
    expect(fixture.emit).toHaveBeenCalledTimes(1);
    await close();
  });
});
