// @vitest-environment happy-dom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiPaymentCheckoutMount } from "./runtime-payment-checkout-mount";

const manifest = vi.hoisted(() => new Map<string, { load: () => Promise<unknown> }>());

vi.mock("./runtime-module-context", () => ({
  usePhiRuntimeModuleState: () => ({ paymentCheckoutAdapterDescriptorsById: { has: () => true } }),
}));
vi.mock("./runtime-module-payment-checkout-adapter-client-manifest", () => ({
  useOptionalPhiRuntimeModulePaymentCheckoutAdapterClientManifest: () => manifest,
}));
vi.mock("../../types/payments", () => ({ phiPaymentCheckoutAdapterId: () => "shop:card" }));

afterEach(cleanup);

const plan = { moduleId: "shop", adapterKey: "card", parameters: {}, expiresAt: null } as never;

async function mount(onError: (message: string) => void) {
  await act(async () => {
    render(<PhiPaymentCheckoutMount plan={plan} locale="en" onComplete={() => undefined} onError={onError} />);
  });
}

describe("PhiPaymentCheckoutMount", () => {
  it("loads a failed adapter again on the next mount", async () => {
    const load = vi.fn()
      .mockImplementationOnce(() => Promise.reject(new Error("chunk missing")))
      .mockImplementation(() => Promise.resolve({ key: "card", Checkout: () => <div>checkout</div> }));
    manifest.set("shop:card", { load });
    const onError = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await mount(onError);
    expect(onError).toHaveBeenCalledWith("chunk missing");
    expect(load).toHaveBeenCalledTimes(1);

    cleanup();
    await mount(onError);
    expect(screen.getByText("checkout")).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
