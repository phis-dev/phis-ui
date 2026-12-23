// @vitest-environment happy-dom

import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PhiFormFieldProviderProps } from "../../../components/forms/form-provider-registry";
import { PhiAuthResetProofControl } from "./reset-proof-control";

const mocks = vi.hoisted(() => ({ request: vi.fn(), assertion: vi.fn() }));

vi.mock("../../../helpers/client-json-request", () => ({ requestPhiJson: mocks.request }));
vi.mock("./passkey-ceremony", () => ({
  getPhiPasskeyCredential: mocks.assertion,
  readFreshPhiPasskeyOptions: (prepared: { options: unknown } | null) => prepared?.options ?? null,
}));
vi.mock("../../../components/forms/form-descriptor-contract", () => ({
  resolvePhiFormText: (text: string) => text,
}));
vi.mock("../../../components/controls/phi-button-control", () => ({
  PhiButtonControl: ({ label, onClick }: { label: string; onClick: () => void }) =>
    createElement("button", { onClick }, label),
}));
vi.mock("../../../components/controls/phi-alert-control", () => ({
  PhiAlertControl: ({ title }: { title: string }) => createElement("p", null, title),
}));
vi.mock("../../../components/controls/phi-flex-control", () => ({
  PhiFlexControl: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../../../components/controls/phi-typography-control", () => ({ PhiTypographyControl: () => null }));

async function mount(extra: Partial<PhiFormFieldProviderProps> = {}) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  const root = createRoot(host);
  const onChange = vi.fn();
  const props = {
    field: { key: "passkey", config: { button: "Confirm", errors: {} } },
    formContext: { getValues: () => ({ token: "abc" }) },
    onChange,
    size: "medium",
    ...extra,
  } as unknown as PhiFormFieldProviderProps;
  const render = (next: Partial<PhiFormFieldProviderProps> = {}) =>
    act(async () => { root.render(createElement(PhiAuthResetProofControl, { ...props, ...next })); });
  await render();
  return { host, onChange, render, close: () => act(async () => root.unmount()) };
}

describe("the reset form's passkey proof", () => {
  beforeEach(() => vi.clearAllMocks());

  it("draws nothing for an account that needs none", async () => {
    mocks.request.mockResolvedValue({ ok: true, payload: { options: null } });
    const view = await mount();
    expect(view.host.textContent).toBe("");
    expect(mocks.request).toHaveBeenCalledWith(
      "/api/auth/password/reset/passkey-options",
      expect.objectContaining({ body: { token: "abc" } }),
    );
    await view.close();
  });

  it("hands the browser's answer to the field", async () => {
    mocks.request.mockResolvedValue({ ok: true, payload: { options: { challenge: "c" } } });
    mocks.assertion.mockResolvedValue({ id: "credential" });
    const view = await mount();
    await act(async () => view.host.querySelector("button")!.click());
    expect(view.onChange).toHaveBeenCalledWith(JSON.stringify({ id: "credential" }));
    await view.close();
  });

  it("drops the proof once a submit that carried it is refused, and asks for a new challenge", async () => {
    mocks.request.mockResolvedValue({ ok: true, payload: { options: { challenge: "c" } } });
    mocks.assertion.mockResolvedValue({ id: "credential" });
    const view = await mount();
    await act(async () => view.host.querySelector("button")!.click());
    await view.render({ value: "proof", disabled: true });
    view.onChange.mockClear();
    mocks.request.mockClear();
    await view.render({ value: "proof", disabled: false });
    expect(view.onChange).toHaveBeenCalledWith("");
    expect(mocks.request).toHaveBeenCalledOnce();
    await view.render({ value: "" });
    expect(view.host.querySelector("button")).not.toBeNull();
    await view.close();
  });

  it("drops the proof when its challenge expires", async () => {
    vi.useFakeTimers();
    mocks.request.mockResolvedValue({ ok: true, payload: { options: { challenge: "c" } } });
    mocks.assertion.mockResolvedValue({ id: "credential" });
    const view = await mount();
    await act(async () => view.host.querySelector("button")!.click());
    await view.render({ value: "proof" });
    view.onChange.mockClear();
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60 * 1000); });
    expect(view.onChange).toHaveBeenCalledWith("");
    await view.close();
    vi.useRealTimers();
  });
});
