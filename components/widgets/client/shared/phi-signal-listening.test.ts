// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PhiSignalRuntimePartition } from "../../../runtime/runtime-signal-partition";
import type { PhiSignal, PhiSignalAddress } from "../../../../types/signals";
import { PHI_SIGNAL_VALUE_SCHEMAS, createPhiSignalAddress, createPhiSignalSubcontrolAddress } from "../../../../types/signals";
import { createPhiPresetCmsInstanceId } from "../../../../types/cms-instance-id";

/**
 * What a Control hears through the real bus: a route set that mixes plain and `json` routes keeps both,
 * a stack-mode Choice sets no value from a `stackMeta` broadcast, and command buttons read and send each
 * button's own routes.
 */

const harness = vi.hoisted(() => ({ partition: null as unknown, sent: [] as unknown[] }));

vi.mock("../../../runtime/runtime-signal-bus", async (importActual) => {
  const actual = await importActual<typeof import("../../../runtime/runtime-signal-bus")>();
  const { useEffect, useEffectEvent } = await import("react");
  return {
    ...actual,
    usePhiSignalListener: (
      handler: (signal: PhiSignal) => void,
      filter?: Parameters<typeof actual.subscribePhiSignals>[2] | null,
      receiver?: Parameters<typeof actual.subscribePhiSignals>[3],
    ) => {
      const handle = useEffectEvent(handler);
      useEffect(() => filter === null
        ? undefined
        : actual.subscribePhiSignals(harness.partition as PhiSignalRuntimePartition, (signal) => handle(signal), filter, receiver),
      [filter, receiver]);
    },
  };
});
vi.mock("../../../runtime/runtime-signal-identity", async (importActual) => ({
  ...await importActual<typeof import("../../../runtime/runtime-signal-identity")>(),
  usePhiSignalIdentity: () => ({ sender: null, scope: null }),
  usePhiSignalEmitter: () => (signal: unknown) => harness.sent.push(signal),
}));
vi.mock("../../../runtime/runtime-signal-partition", () => ({
  usePhiSignalRuntimePartition: () => harness.partition,
}));
vi.mock("../../../controls/phi-options-provider", () => ({
  usePhiControlOptionsProvider: () => ({ options: [], value: null, search: { enabled: false, filterLocally: true } }),
}));

const { emitPhiSignal } = await import("../../../runtime/runtime-signal-bus");
const { usePhiControlSignalController } = await import("./phi-control-signals");
const { usePhiCommandButtons } = await import("./phi-command-buttons");
const { usePhiStackChoiceController } = await import("./phi-choice-controller");

const listen = (capabilityId: string, channel: string, valueType: string, valueSchema?: string) => ({
  routeKey: capabilityId,
  capabilityId,
  scope: "area",
  channel,
  action: "change",
  valueType,
  valueSchema: valueSchema ?? null,
  receiver: "broadcast",
});

async function broadcast(channel: string, value: unknown, valueType: string, valueSchema?: string) {
  await act(async () => {
    emitPhiSignal(harness.partition as PhiSignalRuntimePartition, {
      scope: "area",
      channel,
      action: "change",
      value,
      valueType,
      valueSchema: valueSchema ?? null,
      receiver: "broadcast",
      sender: "controller:test" as PhiSignalAddress,
    } as never);
  });
}

beforeEach(() => {
  harness.sent.length = 0;
  harness.partition = {
    id: "test",
    kind: "area",
    context: { siteKey: null, area: null, pageKey: null, regionKey: null, slotKey: null },
    parent: null,
    listeners: new Set(),
    receiverListenerCounts: new Map(),
    instances: new Map(),
    instanceSubscribers: new Set(),
    pendingSignals: new Map(),
    visualAnchors: new Map(),
    visualAnchorSubscribers: new Set(),
  } satisfies PhiSignalRuntimePartition;
});

/* The Theme page's preset select: its selection is a string, its options are `json`. */
const themeRoutes = {
  emits: [],
  listens: [
    listen("selection", "preset", "string"),
    listen("options", "presetOptions", "json", PHI_SIGNAL_VALUE_SCHEMAS.controlOptions),
  ],
} as never;

describe("a route set mixing routes with and without a value schema", () => {
  it("delivers both to a Control", async () => {
    const set: unknown[] = [];
    const options: unknown[] = [];
    renderHook(() => usePhiControlSignalController({
      signalRoutes: themeRoutes,
      onSetValue: (value) => set.push(value),
      onReceiveCapability: (capabilityId, signal) => {
        if (capabilityId !== "options") return false;
        options.push(signal.value);
        return true;
      },
    }));

    await broadcast("preset", "dawn", "string");
    await broadcast("presetOptions", { options: [] }, "json", PHI_SIGNAL_VALUE_SCHEMAS.controlOptions);

    expect(set).toEqual(["dawn"]);
    expect(options).toEqual([{ options: [] }]);
  });

  it("delivers the plain one to command buttons", async () => {
    const { result } = renderHook(() => usePhiCommandButtons({
      buttons: [{ key: "save", label: "Save", emits: [] }] as never,
      signalRoutes: {
        emits: [],
        listens: [
          listen("enabled", "enabled", "boolean"),
          listen("options", "presetOptions", "json", PHI_SIGNAL_VALUE_SCHEMAS.controlOptions),
        ],
      } as never,
      blockId: undefined as never,
      labels: { actions: {} } as never,
    }));

    await broadcast("enabled", false, "boolean");

    expect(result.current.disabled).toBe(true);
  });
});

describe("a stack-mode Choice", () => {
  it("keeps its pick when another Stack announces itself", async () => {
    const address = (nodeKey: string) => createPhiSignalAddress("cms", createPhiPresetCmsInstanceId(
      { domain: "page", ownerModuleId: "@phis/test/stacks", presetKey: "page", nodeKey },
    ));
    const stackMeta = (activeSlotIndex: number) => ({
      key: address("other"),
      activeSlotIndex,
      slots: [{ index: 0, key: "a", label: "A", hasContent: true }],
    });
    const { result } = renderHook(() => usePhiStackChoiceController({
      config: {
        valueMode: "stack-slot-index",
        value: "1",
        signalRoutes: {
          emits: [{ ...listen("stackMeta", "stackMeta", "none"), action: "activate", receiver: address("own") }],
          listens: [listen("stackMeta", "stackMeta", "json", PHI_SIGNAL_VALUE_SCHEMAS.stackMeta)],
        },
      } as never,
      typeKey: "tab-bar",
      defaultKey: "tabs",
    }));

    await broadcast("stackMeta", stackMeta(0), "json", PHI_SIGNAL_VALUE_SCHEMAS.stackMeta);

    expect(result.current.value).toBe("1");
  });
});

describe("a read-only stack-mode Choice", () => {
  it("still asks its Stack for the slots", () => {
    const stack = createPhiSignalAddress("cms", createPhiPresetCmsInstanceId(
      { domain: "page", ownerModuleId: "@phis/test/stacks", presetKey: "page", nodeKey: "stack" },
    ));
    renderHook(() => usePhiStackChoiceController({
      config: {
        valueMode: "stack-slot-index",
        readOnly: true,
        signalRoutes: {
          emits: [{ ...listen("stackMeta", "stackMeta", "none"), action: "activate", receiver: stack }],
          listens: [],
        },
      } as never,
      typeKey: "steps",
      defaultKey: "steps",
    }));

    expect(harness.sent).toEqual([expect.objectContaining({ channel: "stackMeta", receiver: stack })]);
  });
});

describe("command buttons", () => {
  const blockId = createPhiPresetCmsInstanceId(
    { domain: "page", ownerModuleId: "@phis/test/buttons", presetKey: "page", nodeKey: "commands" },
  );
  const button = (key: string) => createPhiSignalSubcontrolAddress("cms", blockId, key);

  it("applies the capability the addressed button's own route names", async () => {
    const { result } = renderHook(() => usePhiCommandButtons({
      buttons: [{ key: "save", label: "Save", emits: [] }, { key: "cancel", label: "Cancel", emits: [] }] as never,
      signalRoutes: {
        emits: [],
        listens: [
          { ...listen("loading", "busy", "boolean"), receiver: button("save") },
          { ...listen("enabled", "busy", "boolean"), routeKey: "cancel-enabled", receiver: button("cancel") },
        ],
      } as never,
      blockId,
      labels: { actions: {} } as never,
    }));

    await act(async () => {
      emitPhiSignal(harness.partition as PhiSignalRuntimePartition, {
        scope: "area",
        channel: "busy",
        action: "change",
        value: false,
        valueType: "boolean",
        valueSchema: null,
        receiver: button("cancel"),
        sender: "controller:test" as PhiSignalAddress,
      } as never);
    });

    const [save, cancel] = result.current.items;
    expect(cancel).toMatchObject({ disabled: true });
    expect(cancel?.loading).toBeUndefined();
    expect(save).toMatchObject({ disabled: false });
  });

  it("sends the value as the route shapes it", () => {
    const { result } = renderHook(() => usePhiCommandButtons({
      buttons: [{ key: "pick", label: "Pick", emits: [{ capabilityId: "command", value: "red" }] }] as never,
      signalRoutes: {
        emits: [{
          ...listen("command", "field", "json", PHI_SIGNAL_VALUE_SCHEMAS.formField),
          fieldKey: "color",
          receiver: "controller:form",
        }],
        listens: [],
      } as never,
      blockId,
      labels: { actions: {} } as never,
    }));

    act(() => result.current.activate("pick"));

    expect(harness.sent).toEqual([expect.objectContaining({ value: { fieldKey: "color", value: "red" } })]);
  });
});
