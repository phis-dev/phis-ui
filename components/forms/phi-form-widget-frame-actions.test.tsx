// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createPhiSignalAddress, type PhiSignalRoute } from "../../types/signals";
import { PHI_FORM_STACKED_LAYOUT } from "./form-descriptor-contract";
import {
  PhiFormWidgetFrame,
  PhiFormWidgetSubmitOutlet,
  usePhiFormWidgetSubmit,
  type PhiFormWidgetFrameProps,
} from "./phi-form-widget-frame";

const emitted = vi.hoisted(() => vi.fn());

vi.mock("../runtime/runtime-signal-identity", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../runtime/runtime-signal-identity")>()),
  usePhiSignalEmitter: () => emitted,
}));

/*
 * The extra buttons of the submit row: where they stand per width, that a press only sends `command`
 * with the key, and that the form is not submitted by it.
 */

const submit = vi.fn();

function Body() {
  usePhiFormWidgetSubmit(submit);
  return <div data-testid="body"><PhiFormWidgetSubmitOutlet /></div>;
}

const COMMAND_ROUTE: PhiSignalRoute = {
  routeKey: "back",
  capabilityId: "command",
  scope: "area",
  channel: "checkoutBack",
  action: "activate",
  valueType: "string",
  receiver: createPhiSignalAddress("region", "shop"),
};

function frame(props: Partial<PhiFormWidgetFrameProps> = {}) {
  return render(
    <PhiFormWidgetFrame
      submit={{ label: "Continue", align: "start" }}
      actions={[{ key: "back", label: "Back" }]}
      signalRoutes={[COMMAND_ROUTE]}
      {...props}
    >
      <Body />
    </PhiFormWidgetFrame>,
  );
}

function row(container: HTMLElement) {
  return container.querySelector<HTMLElement>(".phi-form-descriptor-actions--extras");
}

afterEach(() => {
  cleanup();
  emitted.mockClear();
  submit.mockClear();
});

describe("the Form Widget's action buttons", () => {
  it("stand in the submit's own row, before it", () => {
    const { container } = frame();
    const cells = [...row(container)!.children];
    expect(cells.map((cell) => cell.className)).toEqual([
      "phi-form-cell phi-form-cell--extras",
      "phi-form-cell phi-form-cell--control phi-form-cell--submit",
    ]);
    expect(cells[0]!.textContent).toBe("Back");
    expect(cells[1]!.textContent).toBe("Continue");
  });

  it("take the label column where the form has one, under the submit in the narrowest step", () => {
    const { container } = frame();
    const style = row(container)!.style;
    expect(style.getPropertyValue("--phi-form-actions-extra-compact")).toBe("1 / 25");
    expect(style.getPropertyValue("--phi-form-actions-extra-row-compact")).toBe("2");
    expect(style.getPropertyValue("--phi-form-actions-extra-medium")).toBe("1 / var(--phi-form-label-end, 11)");
    expect(style.getPropertyValue("--phi-form-actions-extra-row-medium")).toBe("1");
    expect(style.getPropertyValue("--phi-form-actions-extra-wide")).toBe("1 / var(--phi-form-label-end, 9)");
    expect(style.getPropertyValue("--phi-form-actions-template-medium")).toBe("repeat(24, minmax(0, 1fr))");
  });

  it("stand directly left of the submit where the labels are above their fields", () => {
    const { container } = frame({ layout: PHI_FORM_STACKED_LAYOUT });
    const style = row(container)!.style;
    expect(style.getPropertyValue("--phi-form-actions-extra-medium")).toBe("1 / 2");
    expect(style.getPropertyValue("--phi-form-actions-columns-medium")).toBe("2 / 3");
    expect(style.getPropertyValue("--phi-form-actions-template-medium")).toBe("max-content minmax(0, 1fr)");
    // The narrowest step is one column whatever the layout says.
    expect(style.getPropertyValue("--phi-form-actions-extra-row-compact")).toBe("2");
  });

  it("send command with their key and do not submit", () => {
    frame();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(emitted).toHaveBeenCalledTimes(1);
    expect(emitted).toHaveBeenCalledWith(expect.objectContaining({
      channel: "checkoutBack",
      action: "activate",
      valueType: "string",
      value: "back",
      receiver: COMMAND_ROUTE.receiver,
    }));
    expect(submit).not.toHaveBeenCalled();
  });

  it("send nothing along routes of other capabilities", () => {
    frame({ signalRoutes: [{ ...COMMAND_ROUTE, capabilityId: "cancel" }] });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(emitted).not.toHaveBeenCalled();
  });

  it("are not drawn without a submit", () => {
    const { container } = frame({ submit: null });
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(row(container)).toBeNull();
  });
});
