// @vitest-environment happy-dom

import { act, createElement, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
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
    return createElement("p", null, "step");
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
      createElement(PhiAuthWorkflowWidgetClient, { labels: {} as never, proofLabels: {} as never, initialWorkflow: null }),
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
      createElement(PhiAuthWorkflowWidgetClient, { labels: { signInTooLong: "Too long" } as never, proofLabels: {} as never, initialWorkflow: null }),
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

describe("the step the server found pending", () => {
  const pending = { state: "factor-challenge-required", methodKeys: ["passkey"], recoveryCodes: true, next: "/app" };
  const statements = () => drawn.emitted.filter(([capability]) => capability === "conditionStateChange").map(([, value]) => value);

  function tree(initialWorkflow: unknown, answer?: Record<string, unknown>) {
    const widget = createElement(
      PhiSignalIdentityProvider,
      { value: { sender: ADDRESS, receiver: ADDRESS } } as never,
      createElement(PhiAuthWorkflowWidgetClient, {
        labels: {} as never, proofLabels: {} as never, initialWorkflow: initialWorkflow as never,
      }),
    );
    return createElement(
      PhiSignalRuntimePartitionProvider,
      { id: "test", kind: "area", context: { siteKey: null, area: null, pageKey: null, regionKey: null, slotKey: null } } as never,
      answer ? createElement(Page, { answer }, widget) : widget,
    );
  }

  it("is drawn in the first render and reported without waiting for the Controller", async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    expect(renderToString(tree(pending))).toContain("step");
    drawn.emitted.length = 0;
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(tree(pending)));
    expect(host.textContent).toBe("step");
    expect(drawn.emitted.map(([capability]) => capability)).toContain("authWorkflowRequest");
    // The first thing said already, not a correction of an earlier "awaiting credentials".
    expect(statements()).toEqual([{ state: { awaitingCredentials: false, complete: false } }]);
    await act(async () => root.unmount());
  });

  it("gives way to the Controller's answer", async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(tree(pending, { workflow: null })));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(host.textContent).toBe("");
    expect(statements().at(-1)).toEqual({ state: { awaitingCredentials: true, complete: false } });
    await act(async () => root.unmount());
  });

  it("changes nothing where there is none", async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    drawn.emitted.length = 0;
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(tree(null)));
    expect(host.innerHTML).toBe("");
    expect(statements()).toEqual([{ state: { awaitingCredentials: true, complete: false } }]);
    await act(async () => root.unmount());
  });
});
