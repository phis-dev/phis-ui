import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const core = vi.hoisted(() => ({ workflow: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ toString: () => "phis_session=x" }) }));
vi.mock("../../../../../gateway/auth-public-manifest", () => ({ fetchPhiAuthWorkflow: core.workflow }));
vi.mock("../../../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));
vi.mock("../../../../../components/runtime/runtime-module-render-client-manifest", () => ({
  PhiRuntimeModuleRenderClientHost: () => null,
}));
vi.mock("../../../../../components/widgets/label-sets/auth-workflow", () => ({ getPhiAuthWorkflowBodyLabels: async () => ({}) }));
vi.mock("../../proof/label-set", () => ({ getPhiAuthProofLabels: async () => ({}) }));
vi.mock("../../../../../components/widgets/label-sets/runtime-options", () => ({
  buildPhiWidgetLabelTranslatorOptions: () => ({}),
}));

import { PHI_AUTH_CONTROLLER_SERVER_DEFINITION } from "../../controller/server-definition";
import { PhiAuthWorkflowWidget } from "./server";

const pending = { state: "factor-challenge-required", methodKeys: ["totp"], recoveryCodes: true, next: "/" };
const runtime = (access: "guest" | "authenticated") =>
  ({ site: { key: "site" }, locale: {}, viewer: { access } }) as never;

async function initialWorkflow(access: "guest" | "authenticated" = "guest") {
  const element = await PhiAuthWorkflowWidget({ runtime: runtime(access) }) as
    ReactElement<{ componentProps: { initialWorkflow: unknown } }>;
  return element.props.componentProps.initialWorkflow;
}

describe("the step the server hands its Client", () => {
  beforeEach(() => core.workflow.mockReset());

  it("is the one Core says is pending", async () => {
    core.workflow.mockResolvedValue(pending);
    expect(await initialWorkflow()).toEqual(pending);
  });

  it("is none without a pending step, whatever else the answer says", async () => {
    for (const answer of [null, "sign-in-lapsed", { ...pending, state: "complete" }]) {
      core.workflow.mockResolvedValueOnce(answer);
      expect(await initialWorkflow()).toBeNull();
    }
    core.workflow.mockRejectedValueOnce(new Error("unreachable"));
    expect(await initialWorkflow()).toBeNull();
  });

  it("asks nothing about a viewer who is signed in", async () => {
    expect(await initialWorkflow("authenticated")).toBeNull();
    expect(core.workflow).not.toHaveBeenCalled();
  });

  // The same question word for word is what `fetchPhiCoreRead` answers with one request per render.
  it("is asked for exactly as the Controller's preload asks", async () => {
    core.workflow.mockResolvedValue(pending);
    await initialWorkflow();
    await PHI_AUTH_CONTROLLER_SERVER_DEFINITION.serverPreload({ runtime: runtime("guest") } as never);
    expect(core.workflow).toHaveBeenCalledTimes(2);
    expect(core.workflow.mock.calls[1]).toEqual(core.workflow.mock.calls[0]);
  });
});
