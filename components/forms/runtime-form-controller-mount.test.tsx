// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PHI_SIGNAL_VALUE_SCHEMAS, createPhiSignalAddress } from "../../types/signals";
import { createPhiPresetCmsInstanceId } from "../../types/cms-instance-id";
import { PhiRuntimeFormControllerMount } from "./runtime-form-controller-mount";
import { createPhiRuntimeFormControllerAddress } from "./runtime-form-controller-address";

const bus = vi.hoisted(() => ({
  listener: null as null | ((signal: Record<string, unknown>) => void),
  dispatch: vi.fn(),
}));

vi.mock("../runtime/runtime-signal-bus", () => ({
  usePhiSignalDispatcher: () => bus.dispatch,
  usePhiSignalListener: (listener: (signal: Record<string, unknown>) => void) => {
    bus.listener = listener;
  },
}));
vi.mock("../runtime/runtime-signal-registry", () => ({ registerPhiSignalInstance: () => () => undefined }));
vi.mock("../runtime/runtime-signal-partition", () => ({ usePhiSignalRuntimePartition: () => "page" }));

const widget = (nodeKey: string) =>
  createPhiPresetCmsInstanceId({ domain: "page", ownerModuleId: "@phis/test/forms", presetKey: "page", nodeKey });

describe("the state a Form Controller answers with", () => {
  afterEach(() => {
    cleanup();
    bus.dispatch.mockClear();
  });

  const widgetId = widget("own");
  const address = createPhiRuntimeFormControllerAddress(`widget-${widgetId}`);
  const owner = createPhiSignalAddress("cms", widgetId);
  const send = (sender: string) => bus.listener!({
    receiver: address,
    sender,
    scope: "page",
    channel: "values",
    action: "change",
    correlationId: "1",
    value: { values: { a: 1 } },
    valueType: "json",
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
  });

  it("is not sent back to the Form it came from, and reaches it from anyone else", () => {
    render(<PhiRuntimeFormControllerMount instanceKey={`widget-${widgetId}`} />);

    send(owner);
    expect(bus.dispatch).not.toHaveBeenCalled();

    send(createPhiSignalAddress("cms", widget("other")));
    expect(bus.dispatch).toHaveBeenCalledWith(expect.objectContaining({ receiver: owner, channel: "values" }));
  });
});
