import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { emitPhiSignal, inferPhiSignalValueType, subscribePhiSignals } from "./runtime-signal-bus";
import { registerPhiSignalInstance } from "./runtime-signal-registry";
import type { PhiSignalRuntimePartition } from "./runtime-signal-partition";
import { PHI_SIGNAL_VALUE_SCHEMAS, type PhiSignal, type PhiSignalAddress } from "../../types/signals";

/**
 * Delivery to a receiver that has not mounted yet.
 *
 * The rule under test is not "signals are retained" but something narrower: a route persists only if
 * its receiver exists in the same page revision, so an address that is missing at emission time is a
 * promise not yet kept. Holding the signal for it is what makes a first click on a lazily mounted
 * overlay behave like every later one. Everything else -- a wrong address, a mismatched scope, a
 * broadcast -- must still be dropped, or the queue becomes a place where mistakes go to hide.
 */

const RECEIVER = "cms:widget-detail" as PhiSignalAddress;
const SENDER = "controller:builder" as PhiSignalAddress;

function createPartition(): PhiSignalRuntimePartition {
  return {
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
  };
}

function emit(
  partition: PhiSignalRuntimePartition,
  overrides: Partial<Parameters<typeof emitPhiSignal>[1]> = {},
) {
  emitPhiSignal(partition, {
    scope: "page",
    channel: "bindingParams",
    action: "change",
    value: { params: { moduleId: "one" } },
    valueType: "json",
    valueSchema: null,
    sender: SENDER,
    receiver: RECEIVER,
    ...overrides,
  });
}

/** `emitPhiSignal` defers delivery by a microtask, so every assertion waits one out. */
async function settle() {
  await Promise.resolve();
  await Promise.resolve();
}

function mount(partition: PhiSignalRuntimePartition, received: PhiSignal[]) {
  const unregister = registerPhiSignalInstance(partition, {
    address: RECEIVER,
    scope: "page",
  });
  const unsubscribe = subscribePhiSignals(
    partition,
    (signal) => received.push(signal),
    { receiver: RECEIVER },
    RECEIVER,
  );
  return () => {
    unsubscribe();
    unregister();
  };
}

describe("deferred signal delivery", () => {
  it("delivers to a receiver that mounts after the signal was sent", async () => {
    const partition = createPartition();
    const received: PhiSignal[] = [];

    emit(partition);
    await settle();
    expect(received).toHaveLength(0);

    mount(partition, received);
    await settle();
    expect(received).toHaveLength(1);
    expect(received[0]?.value).toEqual({ params: { moduleId: "one" } });
  });

  it("delivers the held signal once, not again on a later remount", async () => {
    const partition = createPartition();
    const received: PhiSignal[] = [];

    emit(partition);
    await settle();

    const unmount = mount(partition, received);
    await settle();
    expect(received).toHaveLength(1);

    unmount();
    mount(partition, received);
    await settle();
    expect(received).toHaveLength(1);
  });

  it("keeps the last value when the same route fires again while the receiver is absent", async () => {
    const partition = createPartition();
    const received: PhiSignal[] = [];

    emit(partition);
    emit(partition, { value: { params: { moduleId: "two" } } });
    await settle();

    mount(partition, received);
    await settle();
    expect(received).toHaveLength(1);
    expect(received[0]?.value).toEqual({ params: { moduleId: "two" } });
  });

  it("delivers straight away once the receiver is there, holding nothing", async () => {
    const partition = createPartition();
    const received: PhiSignal[] = [];

    mount(partition, received);
    emit(partition);
    await settle();

    expect(received).toHaveLength(1);
    expect(partition.pendingSignals.size).toBe(0);
  });

  it("holds nothing for a broadcast, which names no one to wait for", async () => {
    const partition = createPartition();
    emit(partition, { receiver: "broadcast" });
    await settle();
    expect(partition.pendingSignals.size).toBe(0);
  });

  it("holds nothing for a signal with no receiver at all", async () => {
    const partition = createPartition();
    emit(partition, { receiver: null });
    await settle();
    expect(partition.pendingSignals.size).toBe(0);
  });

  it("delivers in the scope the receiver registered, not the one the sender named", async () => {
    /*
     * An address is registered in exactly one scope, so the scope a sender names is a repetition of
     * something the receiver already states -- and a repetition that could disagree. It used to be
     * half of the address: a signal named `page` for a block registered as `area` was not late, it
     * was undeliverable, and it went in the bin without a word.
     */
    const partition = createPartition();
    const received: PhiSignal[] = [];

    emit(partition);
    await settle();
    expect(partition.pendingSignals.size).toBe(1);

    registerPhiSignalInstance(partition, { address: RECEIVER, scope: "area" });
    subscribePhiSignals(partition, (signal) => received.push(signal), { receiver: RECEIVER }, RECEIVER);
    await settle();

    expect(received).toHaveLength(1);
    expect(received[0]?.scope).toBe("area");
    expect(partition.pendingSignals.size).toBe(0);
  });

  it("waits for the listener, not merely for the instance", async () => {
    const partition = createPartition();
    const received: PhiSignal[] = [];

    emit(partition);
    await settle();

    registerPhiSignalInstance(partition, { address: RECEIVER, scope: "page" });
    await settle();
    expect(received).toHaveLength(0);
    expect(partition.pendingSignals.size).toBe(1);

    subscribePhiSignals(partition, (signal) => received.push(signal), { receiver: RECEIVER }, RECEIVER);
    await settle();
    expect(received).toHaveLength(1);
  });

  it("releases a held signal to every listener the same commit subscribed, not just the first", async () => {
    /*
     * The Edit user form: its address was registered by the Form frame before the descriptor's chunk
     * arrived, and the descriptor then subscribed its Form binding ahead of its `recordOpen` listener.
     * Flushing inside the first subscription handed the row action to the binding alone.
     */
    const partition = createPartition();
    const first: PhiSignal[] = [];
    const second: PhiSignal[] = [];

    registerPhiSignalInstance(partition, { address: RECEIVER, scope: "page" });
    emit(partition);
    await settle();
    expect(partition.pendingSignals.size).toBe(1);

    subscribePhiSignals(partition, (signal) => first.push(signal), undefined, RECEIVER);
    subscribePhiSignals(partition, (signal) => second.push(signal), { receiver: RECEIVER });
    await settle();

    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(partition.pendingSignals.size).toBe(0);
  });

  it("keeps two routes to the same receiver apart", async () => {
    const partition = createPartition();
    const received: PhiSignal[] = [];

    emit(partition);
    emit(partition, { channel: "dialog", action: "activate", value: null, valueType: "none" });
    await settle();

    mount(partition, received);
    await settle();
    expect(received).toHaveLength(2);
    expect(received[0]?.channel).toBe("bindingParams");
    expect(received[1]?.channel).toBe("dialog");
  });
});

/**
 * Being registered is not the same as listening.
 *
 * A block registers its address when it mounts, but the subscription that answers to that address
 * arrives in a separate effect -- so delivery waits for both. What made this worth a test is the
 * shape that satisfies neither half: a listener subscribing by scope and channel says nothing about
 * which address it is, so its instance can be registered, the signal correctly routed, and the
 * message still held for a listener the bus has no way to recognise. That is what a sequence layout
 * did, and every command aimed at one waited forever with nothing reported anywhere.
 */
describe("a listener that does not name its address", () => {
  it("leaves an addressed signal waiting, even with the instance registered", async () => {
    const partition = createPartition();
    const received: PhiSignal[] = [];
    const unregister = registerPhiSignalInstance(partition, { address: RECEIVER, scope: "page" });
    const unsubscribe = subscribePhiSignals(
      partition,
      (signal) => received.push(signal),
      { scopes: ["page"], channels: ["bindingParams"] },
    );

    emit(partition);
    await settle();
    expect(received).toHaveLength(0);
    expect(partition.pendingSignals.get(RECEIVER)?.size).toBe(1);

    unsubscribe();
    unregister();
  });

  it("delivers once the same listener declares the address it answers to", async () => {
    // The third argument, which is the whole fix: the filter still selects by scope and channel, and
    // the address is stated separately so the bus can count a listener for it.
    const partition = createPartition();
    const received: PhiSignal[] = [];
    const unregister = registerPhiSignalInstance(partition, { address: RECEIVER, scope: "page" });
    const unsubscribe = subscribePhiSignals(
      partition,
      (signal) => received.push(signal),
      { scopes: ["page"], channels: ["bindingParams"] },
      RECEIVER,
    );

    emit(partition);
    await settle();
    expect(received).toHaveLength(1);
    expect(received[0]?.receiver).toBe(RECEIVER);

    unsubscribe();
    unregister();
  });

  it("answers for every address it names, not only the first", async () => {
    /*
     * A Command Toolbar listens once and answers for its own address and for every button in it, each
     * addressed separately. Naming one of them left the rest registered but unheard: the signal was
     * held rather than dropped, so nothing complained -- a Save button never learned it should read
     * "Create", and Undo never learned it was disabled on an empty history.
     */
    const partition = createPartition();
    const second = "cms:widget-detail:save" as PhiSignalAddress;
    const received: PhiSignal[] = [];
    const unregister = [
      registerPhiSignalInstance(partition, { address: RECEIVER, scope: "page" }),
      registerPhiSignalInstance(partition, { address: second, scope: "page" }),
    ];
    const unsubscribe = subscribePhiSignals(
      partition,
      (signal) => received.push(signal),
      { scopes: ["page"], channels: ["bindingParams"] },
      [RECEIVER, second],
    );

    emit(partition, { receiver: second });
    await settle();
    expect(received.map((signal) => signal.receiver)).toEqual([second]);

    emit(partition);
    await settle();
    expect(received.map((signal) => signal.receiver)).toEqual([second, RECEIVER]);
    expect(partition.pendingSignals.size).toBe(0);

    unsubscribe();
    for (const dispose of unregister) dispose();
    expect(partition.receiverListenerCounts.size).toBe(0);
  });
});

describe("the value type a signal is given when its sender states none", () => {
  it("reads an empty list as an identity list, not as numbers", () => {
    expect(inferPhiSignalValueType([])).toBe("string[]");
    expect(inferPhiSignalValueType([1, 2])).toBe("number[]");
    expect(inferPhiSignalValueType(["a"])).toBe("string[]");
  });
});

describe("held form-field signals", () => {
  const write = (partition: PhiSignalRuntimePartition, fieldKey: string, value: string) => emit(partition, {
    channel: "field",
    value: { fieldKey, value },
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formField,
  });

  it("keeps one write per field, the latest", async () => {
    const partition = createPartition();
    const received: PhiSignal[] = [];
    write(partition, "a", "first");
    write(partition, "b", "other");
    write(partition, "a", "second");
    await settle();

    const unmount = mount(partition, received);
    await settle();

    expect(received.map((signal) => signal.value)).toEqual([
      { fieldKey: "a", value: "second" },
      { fieldKey: "b", value: "other" },
    ]);
    unmount();
  });
});

describe("a registered receiver that answers nothing", () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("NODE_ENV", "development");
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  // Each receiver is reported once per page, so every case has an address of its own.
  const hold = async (partition: PhiSignalRuntimePartition, address: string) => {
    emit(partition, { receiver: address as PhiSignalAddress });
    await vi.advanceTimersByTimeAsync(4_000);
    return registerPhiSignalInstance(partition, { address: address as PhiSignalAddress, scope: "page" });
  };

  it("is not reported while its Client is still loading, counted from its registration", async () => {
    const partition = createPartition();
    await hold(partition, "cms:lazy-form");
    await vi.advanceTimersByTimeAsync(3_000);
    const unsubscribe = subscribePhiSignals(partition, () => undefined, { receiver: "cms:lazy-form" as PhiSignalAddress }, "cms:lazy-form" as PhiSignalAddress);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(warn).not.toHaveBeenCalled();
    unsubscribe();
  });

  it("is reported once five seconds after its registration", async () => {
    const partition = createPartition();
    await hold(partition, "cms:deaf-form");
    await vi.advanceTimersByTimeAsync(4_900);
    expect(warn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("cms:deaf-form is registered but no listener answers");
  });
});
