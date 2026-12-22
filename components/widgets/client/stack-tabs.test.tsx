import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({ disabled: false, items: [] as { disabled?: boolean }[] }));

vi.mock("./shared/phi-choice-controller", () => ({
  usePhiStackChoiceController: () => ({
    options: [{ value: "0", label: "A" }, { value: "1", label: "B", disabled: true }],
    value: "0",
    disabled: harness.disabled,
    publish: () => undefined,
  }),
}));
vi.mock("../../runtime/runtime-signal-identity", () => ({ usePhiSignalIdentity: () => ({ receiver: null }) }));
vi.mock("../../controls/phi-tabs-control", () => ({
  PhiTabsControl: ({ items }: { items: { disabled?: boolean }[] }) => {
    harness.items = items;
    return null;
  },
}));

const { PhiTabBarWidgetClient } = await import("./stack-tabs");

function draw(disabled: boolean) {
  harness.disabled = disabled;
  renderToStaticMarkup(<PhiTabBarWidgetClient config={{ options: [] }} />);
  return harness.items.map((item) => item.disabled === true);
}

describe("the Tab bar", () => {
  it("greys out a disabled option, and every tab when the bar is disabled", () => {
    expect(draw(false)).toEqual([false, true]);
    expect(draw(true)).toEqual([true, true]);
  });
});
