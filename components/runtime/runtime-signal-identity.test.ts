import { describe, expect, it, vi } from "vitest";

import { emitPhiSignalCapability } from "./runtime-signal-identity";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../types/signals";

describe("emitPhiSignalCapability", () => {
  it("wraps the value for a route that names a Form field", () => {
    const emit = vi.fn();

    emitPhiSignalCapability(emit, [{
      routeKey: "picked",
      capabilityId: "picked",
      scope: "page",
      channel: "field",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formField,
      receiver: "controller:form" as never,
      fieldKey: "color",
    }], "picked", "red");

    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ value: { fieldKey: "color", value: "red" } }));
  });
});
