// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiButtonWidget } from "./client";
import type { PhiButtonWidgetConfig } from "./config";

const emitCapability = vi.fn();

vi.mock("../../../../../components/widgets/client/shared/phi-control-signals", () => ({
  usePhiControlSignalController: () => ({ key: "button", disabled: false, readOnly: false, emitCapability }),
}));
vi.mock("../../../../../components/widgets/client/shared/phi-control-badge", () => ({
  usePhiControlBadgeController: () => ({ enabled: false, visible: false }),
}));
vi.mock("../../../../../components/controls/phi-button-control", () => ({
  PhiButtonControl: ({ onClick }: { onClick: () => void }) => <button type="button" onClick={onClick}>go</button>,
}));

afterEach(() => { cleanup(); emitCapability.mockClear(); });

const press = (...capabilities: string[]) => {
  const config = {
    key: "go",
    value: "open",
    signalRoutes: { emits: capabilities.map((capabilityId) => ({ capabilityId })) },
  } as unknown as PhiButtonWidgetConfig;
  const view = render(<PhiButtonWidget config={config} link={{ href: "/a", newTab: false, external: false }} />);
  fireEvent.click(view.getByRole("button"));
  return emitCapability.mock.calls;
};

describe("a Button press", () => {
  it("sends only the target where only navigate is wired", () => {
    expect(press("navigate")).toEqual([["navigate", { path: "/a" }]]);
  });

  it("sends each other wired capability once, whatever is listed first", () => {
    expect(press("navigate", "activate", "command", "command")).toEqual([
      ["navigate", { path: "/a" }],
      ["activate", "open"],
      ["command", "open"],
    ]);
  });
});
