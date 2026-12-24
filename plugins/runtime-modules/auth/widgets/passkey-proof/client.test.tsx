// @vitest-environment happy-dom

import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PhiAuthPasskeyProofWidgetClient } from "./client";

const core = vi.hoisted(() => ({
  security: {} as Record<string, unknown>,
  options: {} as { ok: boolean; payload: Record<string, unknown> },
  asked: 0,
}));

vi.mock("../../../../../components/runtime/runtime-signal-bus", () => ({
  createPhiSignalCorrelationId: () => "fixture",
  usePhiSignalListener: () => undefined,
}));
vi.mock("../../../../../components/runtime/runtime-signal-identity", () => ({
  usePhiSignalIdentity: () => ({ sender: "fixture", receiver: "fixture" }),
  usePhiSignalEmitter: () => vi.fn(),
  emitPhiSignalCapability: vi.fn(),
}));
vi.mock("../../../../../helpers/client-json-request", () => ({
  requestPhiJson: async () => {
    core.asked += 1;
    return core.options;
  },
}));
vi.mock("../../../../../helpers/shared-pending-read", () => ({
  fetchPhiSharedRead: async () => new Response(JSON.stringify(core.security)),
}));
vi.mock("../../webauthn-support", () => ({ usePhiWebAuthnSupported: () => true }));
vi.mock("../../../../../components/controls/phi-flex-control", () => ({
  PhiFlexControl: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../../../../../components/controls/phi-typography-control", () => ({
  PhiTypographyControl: ({ children }: { children: ReactNode }) => createElement("p", null, children),
}));
vi.mock("../../../../../components/controls/phi-otp-control", () => ({ PhiOtpControl: () => null }));
vi.mock("../../../../../components/controls/phi-skeleton-control", () => ({ PhiSkeletonControl: () => null }));

vi.mock("../../../../../components/controls/phi-alert-control", () => ({
  PhiAlertControl: ({ title }: { title: string }) => createElement("p", null, title),
}));
vi.mock("../../../../../components/controls/phi-button-control", () => ({
  PhiButtonControl: ({ label }: { label: string }) => createElement("button", null, label),
}));

const labels = {
  intro: "Confirm.",
  secondFactorRequired: "Set up a second factor first.",
  proof: { code: "Authenticator code", confirmPasskey: "Use a passkey", failed: "failed" },
} as never;

async function draw() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(PhiAuthPasskeyProofWidgetClient, { config: {} as never, labels })));
  const text = host.textContent ?? "";
  await act(async () => root.unmount());
  return text;
}

describe("the second factor of a new token", () => {
  beforeEach(() => {
    core.security = {
      factors: [{ type: 2, confirmedAt: "2026-01-01" }, { type: 1 }],
      secondFactorMethods: ["totp", "passkey"],
    };
    core.asked = 0;
    core.options = { ok: false, payload: { code: "second_factor_required" } };
  });

  it("says above the code cells what goes into them", async () => {
    expect(await draw()).toContain("Authenticator code");
  });

  it("offers no code where the Site does not accept an authenticator app", async () => {
    core.security.secondFactorMethods = ["passkey"];
    const text = await draw();
    expect(text).not.toContain("Authenticator code");
    expect(text).toContain("Set up a second factor first.");
  });

  it("offers the passkey only where the Site accepts it", async () => {
    core.options = { ok: true, payload: { options: {} } };
    expect(await draw()).toContain("Use a passkey");
    core.security.secondFactorMethods = ["totp"];
    const text = await draw();
    expect(text).not.toContain("Use a passkey");
    expect(text).toContain("Authenticator code");
  });

  it("asks Core for a passkey challenge only where a passkey can be the proof", async () => {
    core.security.factors = [{ type: 2, confirmedAt: "2026-01-01" }];
    expect(await draw()).toContain("Authenticator code");
    core.security = { factors: [{ type: 1 }], secondFactorMethods: ["totp"] };
    await draw();
    expect(core.asked).toBe(0);
    core.security.secondFactorMethods = ["passkey"];
    await draw();
    expect(core.asked).toBe(1);
  });

  it("reads past the email code in the list: a token is never made with it", async () => {
    core.security.secondFactorMethods = ["totp", "passkey", "email-otp"];
    core.security.factors = [{ type: 2, confirmedAt: "2026-01-01" }, { type: 4, confirmedAt: "2026-01-01" }];
    expect(await draw()).toContain("Authenticator code");
  });

  it("refuses an answer that does not say what the Site accepts", async () => {
    delete core.security.secondFactorMethods;
    expect(await draw()).toBe("failed");
  });
});
