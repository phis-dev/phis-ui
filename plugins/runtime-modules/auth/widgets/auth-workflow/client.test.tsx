// @vitest-environment happy-dom

import { act, createElement, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { usePhiSignalDispatcher } from "../../../../../components/runtime/runtime-signal-bus";
import { PhiSignalIdentityProvider } from "../../../../../components/runtime/runtime-signal-identity";
import {
  PhiSignalRuntimePartitionProvider,
  usePhiSignalRuntimePartition,
} from "../../../../../components/runtime/runtime-signal-partition";
import { registerPhiSignalInstance } from "../../../../../components/runtime/runtime-signal-registry";
import { PHI_SIGNAL_VALUE_SCHEMAS, type PhiSignalAddress } from "../../../../../types/signals";
import { PhiAuthWorkflowWidgetClient } from "./client";

const drawn = vi.hoisted(() => ({
  methodKeys: null as null | readonly string[],
  complete: null as null | ((done: { area: string | null; next: string }) => void),
  emitted: [] as Array<[string, unknown]>,
}));
vi.mock("../../../../../components/runtime/runtime-signal-identity", async (load) => ({
  ...await load<typeof import("../../../../../components/runtime/runtime-signal-identity")>(),
  emitPhiSignalCapability: (_emit: unknown, _routes: unknown, capability: string, value: unknown) => {
    drawn.emitted.push([capability, value]);
  },
}));
vi.mock("../../../../../components/controls/phi-alert-control", () => ({
  PhiAlertControl: ({ title }: { title: string }) => createElement("p", null, title),
}));
vi.mock("./body", () => ({
  PhiAuthWorkflowBody: ({ methodKeys, onComplete }: {
    methodKeys: readonly string[];
    onComplete: (done: { area: string | null; next: string }) => void;
  }) => {
    drawn.methodKeys = methodKeys;
    drawn.complete = onComplete;
    return null;
  },
}));

const ADDRESS = "cms:step" as PhiSignalAddress;

/** A Page's Widget: registered in "page", while the Controller's routes say "area". */
function Page({ children, answer }: { children?: ReactNode; answer?: Record<string, unknown> }) {
  const partition = usePhiSignalRuntimePartition();
  const dispatch = usePhiSignalDispatcher();
  useEffect(() => registerPhiSignalInstance(partition, { address: ADDRESS, scope: "page" }), [partition]);
  useEffect(() => {
    // The Controller's answer to the question the Widget asked on mount, as after a reload.
    const timer = setTimeout(() => dispatch({
      scope: "area",
      channel: "workflow",
      action: "change",
      value: (answer ?? { workflow: { state: "factor-challenge-required", methodKeys: ["totp"], recoveryCodes: true, next: "/app" } }) as never,
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.authWorkflowState,
      receiver: ADDRESS,
      sender: "controller:auth" as PhiSignalAddress,
    }), 0);
    return () => clearTimeout(timer);
  }, [answer, dispatch]);
  return children;
}

describe("the second step's Widget on a Page", () => {
  it("draws the step the pending challenge asks for from the reply addressed to it", async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const root = createRoot(document.createElement("div"));
    const widget = createElement(
      PhiSignalIdentityProvider,
      { value: { sender: ADDRESS, receiver: ADDRESS } } as never,
      createElement(PhiAuthWorkflowWidgetClient, { labels: {} as never, proofLabels: {} as never }),
    );
    await act(async () => {
      root.render(createElement(
        PhiSignalRuntimePartitionProvider,
        { id: "test", kind: "area", context: { siteKey: null, area: null, pageKey: null, regionKey: null, slotKey: null } } as never,
        createElement(Page, null, widget),
      ));
    });
    await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(drawn.methodKeys).toEqual(["totp"]);
    drawn.emitted.length = 0;
    await act(async () => drawn.complete!({ area: "app", next: "/app" }));
    // Signed in, not anonymous again: the Widgets beside it are told so, and offer no new ceremony.
    expect(drawn.emitted.filter(([capability]) => capability === "conditionStateChange"))
      .toEqual([["conditionStateChange", { state: { awaitingCredentials: true, complete: true } }]]);
    await act(async () => root.unmount());
  });

  it("says that the sign-in lapsed, and draws no step", async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    drawn.methodKeys = null;
    const host = document.createElement("div");
    const root = createRoot(host);
    const widget = createElement(
      PhiSignalIdentityProvider,
      { value: { sender: ADDRESS, receiver: ADDRESS } } as never,
      createElement(PhiAuthWorkflowWidgetClient, { labels: { signInTooLong: "Too long" } as never, proofLabels: {} as never }),
    );
    const answer = { workflow: null, signInLapsed: true };
    await act(async () => {
      root.render(createElement(
        PhiSignalRuntimePartitionProvider,
        { id: "test", kind: "area", context: { siteKey: null, area: null, pageKey: null, regionKey: null, slotKey: null } } as never,
        createElement(Page, { answer }, widget),
      ));
    });
    await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(host.textContent).toBe("Too long");
    expect(drawn.methodKeys).toBeNull();
    await act(async () => root.unmount());
  });
});
