// @vitest-environment happy-dom

import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import type { PhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-types/auth-workflow";
import { PhiAuthWorkflowBody } from "./body";

vi.mock("../../webauthn-support", () => ({ usePhiWebAuthnSupported: () => false }));
vi.mock("../../passkey-ceremony", () => ({}));
vi.mock("../../recovery-code-list", () => ({ PhiAuthRecoveryCodeList: () => null }));
vi.mock("../../../../../components/controls/phi-button-control", () => ({
  PhiButtonControl: ({ label, onClick }: { label: string; onClick: () => void }) =>
    createElement("button", { onClick }, label),
}));
vi.mock("../../../../../components/controls/phi-alert-control", () => ({
  PhiAlertControl: ({ title }: { title: string }) => createElement("p", null, title),
}));
vi.mock("../../../../../components/controls/phi-flex-control", () => ({
  PhiFlexControl: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../../../../../components/controls/phi-text-control", () => ({ PhiTextControl: () => null }));
vi.mock("../../../../../components/controls/phi-otp-control", () => ({ PhiOtpControl: () => null }));
vi.mock("../../../../../components/controls/phi-qr-code-control", () => ({ PhiQrCodeControl: () => null }));
vi.mock("../../../../../components/controls/phi-typography-control", () => ({ PhiTypographyControl: () => null }));

const labels = {
  startOver: "Sign in as someone else",
  errors: { signOutFailed: "Could not sign out." },
  enroll: {},
  challenge: {},
  passkey: { errors: {} },
} as unknown as PhiAuthWorkflowBodyLabels;

async function mount(mode: "enroll" | "challenge", onStartOver?: () => Promise<void>) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => {
    root.render(createElement(PhiAuthWorkflowBody, {
      mode, methodKeys: ["totp"], next: "/", labels, onComplete: () => undefined, ...(onStartOver ? { onStartOver } : {}),
    }));
  });
  const link = () => [...host.querySelectorAll("button")].find((button) => button.textContent === labels.startOver);
  return { host, link, close: () => act(async () => root.unmount()) };
}

describe("the way out of the second step", () => {
  for (const mode of ["challenge", "enroll"] as const) {
    it(`${mode}: is offered to a waiting sign-in and runs its sign-out`, async () => {
      const onStartOver = vi.fn(async () => undefined);
      const view = await mount(mode, onStartOver);
      await act(async () => view.link()!.click());
      expect(onStartOver).toHaveBeenCalledOnce();
      await view.close();
    });
  }

  it("says so when the sign-out fails", async () => {
    const view = await mount("challenge", async () => { throw new Error("offline"); });
    await act(async () => view.link()!.click());
    expect(view.host.textContent).toContain("Could not sign out.");
    await view.close();
  });

  it("is absent where no sign-in is waiting", async () => {
    const view = await mount("enroll");
    expect(view.link()).toBeUndefined();
    await view.close();
  });
});
