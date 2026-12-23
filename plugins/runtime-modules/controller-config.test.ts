import { afterEach, describe, expect, it, vi } from "vitest";

import { readPhiRuntimeControllerConfig } from "../registries/runtime-controller-core";
import { PHI_GROUPS_RUNTIME_CONTROLLER_DEFINITION } from "./groups/controller/definition";
import { PHI_LOCALIZATION_RUNTIME_CONTROLLER_DEFINITION } from "./localization/controller/definition";
import { PHI_USER_MANAGEMENT_RUNTIME_CONTROLLER_DEFINITION } from "./user-management/controller/definition";

afterEach(() => vi.restoreAllMocks());

const route = { routeKey: "a", capabilityId: "reload", scope: "page", channel: "reload", action: "activate", valueType: "none", receiver: "broadcast" };

describe("a Controller's config", () => {
  it("is refused for a value of the wrong shape, by the field's name", () => {
    expect(() => PHI_LOCALIZATION_RUNTIME_CONTROLLER_DEFINITION.parseConfig({ signalRoutes: { emits: [{ routeKey: "a" }] } }))
      .toThrow(/signalRoutes\.emits\[0\]/);
    expect(() => PHI_GROUPS_RUNTIME_CONTROLLER_DEFINITION.parseConfig({ createResourceKey: "other" }))
      .toThrow(/createResourceKey/);
    expect(() => PHI_GROUPS_RUNTIME_CONTROLLER_DEFINITION.parseConfig({ messages: { created: "x", invitationSent: "y", errors: {} } }))
      .toThrow(/messages\.errors\.failed/);
    expect(() => PHI_USER_MANAGEMENT_RUNTIME_CONTROLLER_DEFINITION.parseConfig({ grants: { params: {} } }))
      .toThrow(/grants\.done/);
  });

  it("is contained: nothing to mount, and the error said", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(readPhiRuntimeControllerConfig(PHI_LOCALIZATION_RUNTIME_CONTROLLER_DEFINITION, { signalRoutes: "no" })).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
    expect(readPhiRuntimeControllerConfig(PHI_LOCALIZATION_RUNTIME_CONTROLLER_DEFINITION, { signalRoutes: { emits: [route] } }))
      .toMatchObject({ config: { signalRoutes: { emits: [{ routeKey: "a" }] } } });
  });
});
