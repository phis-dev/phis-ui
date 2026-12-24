// @vitest-environment happy-dom

import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PhiAuthEmailCodeWidgetClient, readPhiAuthEmailCodeAccount, type PhiAuthEmailCodeWidgetLabels } from "./client";

const core = vi.hoisted(() => ({ security: {} as Record<string, unknown> }));

vi.mock("../../../../../components/runtime/runtime-signal-bus", () => ({
  createPhiSignalCorrelationId: () => "fixture",
  usePhiSignalListener: () => undefined,
}));
vi.mock("../../../../../components/runtime/runtime-signal-identity", () => ({
  usePhiSignalIdentity: () => ({ sender: "fixture", receiver: "fixture" }),
  usePhiSignalEmitter: () => vi.fn(),
  emitPhiSignalCapability: vi.fn(),
}));
vi.mock("../../../../../components/root/phi-intl-locale", () => ({ usePhiIntlTimeZone: () => "UTC" }));
vi.mock("../../../../../helpers/shared-pending-read", () => ({
  fetchPhiSharedRead: async () => new Response(JSON.stringify(core.security)),
  forgetPhiSharedReads: () => undefined,
}));
vi.mock("../../proof/step", () => ({ PhiAuthProofStep: () => null }));
vi.mock("../auth-workflow/email-code-step", () => ({ PhiAuthEmailCodeStep: () => null }));
vi.mock("../../recovery-code-list", () => ({ PhiAuthRecoveryCodeList: () => null }));
vi.mock("../../../../../components/controls/phi-flex-control", () => ({ PhiFlexControl: ({ children }: { children: ReactNode }) => children }));
vi.mock("../../../../../components/controls/phi-skeleton-control", () => ({ PhiSkeletonControl: () => null }));
vi.mock("../../../../../components/controls/phi-tag-control", () => ({
  PhiTagControl: ({ children }: { children: ReactNode }) => createElement("em", null, children),
}));
vi.mock("../../../../../components/controls/phi-typography-control", () => ({
  PhiTypographyControl: ({ children }: { children: ReactNode }) => createElement("p", null, children),
}));
vi.mock("../../../../../components/controls/phi-alert-control", () => ({
  PhiAlertControl: ({ title }: { title: string }) => createElement("p", null, title),
}));
vi.mock("../../../../../components/controls/phi-button-control", () => ({
  PhiButtonControl: ({ label }: { label: string }) => createElement("button", null, label),
}));
vi.mock("../../../../../components/controls/phi-confirm-control", () => ({
  PhiConfirmControl: ({ trigger }: { trigger: { label: string } }) => createElement("button", null, trigger.label),
}));

const labels = {
  turnOn: "Turn on", turnOff: "Turn off", on: "On", off: "Off", codesGoTo: "Codes go to %1.",
  resting: "Resting.", strongFrom: "From %1 strong.", loadFailed: "load failed", workflow: { email: {} }, proof: {},
} as unknown as PhiAuthEmailCodeWidgetLabels;

const account = (factors: unknown[], signInFactorMethods: string[], requirement: string | null = null, graceUntil: string | null = null) =>
  ({ factors, signInFactorMethods, policy: { factor: { requirement, graceUntil } } });
const EMAIL = { id: "e", type: 4, confirmedAt: "2026-12-01T00:00:00.000Z" };

let root: Root | null = null;
async function draw() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root!.render(createElement(PhiAuthEmailCodeWidgetClient, {
    config: { signalRoutes: null }, address: "a@example.org", locale: "en", labels,
  })));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  return host.textContent ?? "";
}
beforeEach(() => { core.security = account([], []); });
afterEach(async () => { await act(async () => root?.unmount()); root = null; });

describe("the email code panel", () => {
  it("is off without the factor", async () => {
    const text = await draw();
    expect(text).toContain("Off");
    expect(text).toContain("Turn on");
  });

  it("is on, and says where the codes go", async () => {
    core.security = account([EMAIL], ["email-otp"]);
    const text = await draw();
    expect(text).toContain("On");
    expect(text).toContain("Codes go to a@example.org.");
    expect(text).toContain("Turn off");
    expect(text).not.toContain("Resting.");
  });

  it("rests while the sign-in asks something else", async () => {
    core.security = account([EMAIL], ["totp"]);
    expect(await draw()).toContain("Resting.");
  });

  it("warns of the day an email code stops being enough", async () => {
    core.security = account([EMAIL], ["email-otp"], "strong-second-factor", "2099-02-01T00:00:00.000Z");
    expect(await draw()).toContain("From Feb 1, 2099 strong.");
  });

  it("refuses an answer that does not say what the sign-in asks", () => {
    expect(() => readPhiAuthEmailCodeAccount({ factors: [], policy: { factor: { requirement: null, graceUntil: null } } }, "failed", 0))
      .toThrow("failed");
  });
});
