// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { createPhiControlOptionsProviderClient, usePhiControlOptionsProvider } from "./phi-options-provider";

const load = vi.fn(async ({ dependencies }: { dependencies: Record<string, unknown> }) => dependencies.template);
const Provider = createPhiControlOptionsProviderClient({
  key: "@phis/ui/test/preview" as never,
  load,
  resolveLoadKey: ({ dependencies }) => String(dependencies.template),
  resolve: () => ({ options: [] }),
});
const optionsProvider = {
  providerKey: "@phis/ui/test/preview" as never,
  dependencies: [{ source: "form" as const, valuePath: "template", param: "template" }],
};

afterEach(() => vi.useRealTimers());

describe("an options provider that depends on another field", () => {
  it("asks at once when first drawn and once after the field stops changing", async () => {
    vi.useFakeTimers();
    const hook = renderHook(
      ({ template }) => usePhiControlOptionsProvider({ optionsProvider, formValues: { template } }),
      {
        initialProps: { template: "P" },
        wrapper: ({ children }: { children: ReactNode }) => (
          <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}><Provider>{children}</Provider></PhiIntlLocaleProvider>
        ),
      },
    );
    expect(load).toHaveBeenCalledTimes(1);
    for (const template of ["PH", "PHI", "PHI-"]) {
      hook.rerender({ template });
      await act(() => vi.advanceTimersByTimeAsync(100));
    }
    expect(load).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(250));
    expect(load).toHaveBeenCalledTimes(2);
    expect(load.mock.lastCall?.[0].dependencies).toEqual({ template: "PHI-" });
  });
});
