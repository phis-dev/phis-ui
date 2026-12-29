"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
} from "react";

import type {
  PhiSignal,
  PhiSignalAction,
  PhiSignalAddress,
  PhiSignalRuntimeContext,
  PhiSignalValue,
  PhiSignalValueType,
} from "../../types/signals";
import { PHI_SIGNAL_VALUE_SCHEMAS, readPhiSignalValueSchema } from "../../types/signals";
import { isPhiRecord } from "../../helpers/is-record";
import {
  matchesPhiSignalRuntimeContext,
  readPhiSignalInstanceRegisteredAt,
  resolvePhiSignalDeliverability,
  resolvePhiSignalReceiverScope,
  resolvePhiSignalDeliveryPartition,
} from "./runtime-signal-registry";
import {
  usePhiSignalRuntimePartition,
  type PhiSignalRuntimePartition,
} from "./runtime-signal-partition";

/*
 * The build mode, as the Site's bundler states it: Next replaces `process.env.NODE_ENV` with a constant,
 * so the diagnostics behind it fall out of a production build. Declared here, as far as it is read, so a
 * Module package compiling this file needs no Node types for a value that never reaches Node.
 */
declare const process: { env: { NODE_ENV?: string } };

export type PhiSignalFilter = {
  scopes?: readonly PhiSignal["scope"][];
  channels?: readonly PhiSignal["channel"][];
  actions?: readonly PhiSignalAction[];
  valueSchemas?: readonly NonNullable<PhiSignal["valueSchema"]>[];
  receiver?: PhiSignal["receiver"];
  context?: PhiSignalRuntimeContext;
};

const runtimeOriginId =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export type PhiSignalInput = Omit<PhiSignal, "originId" | "correlationId" | "timestamp"> & {
  originId?: string | null;
  correlationId?: string | null;
  timestamp?: number | null;
};

export type PhiSignalDispatch = (signal: PhiSignalInput) => void;

export function createPhiSignalCorrelationId() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function matchesPhiSignalFilter(
  partition: PhiSignalRuntimePartition,
  signal: PhiSignal,
  filter: PhiSignalFilter | undefined,
) {
  if (!filter) {
    return true;
  }
  if (filter.scopes && !filter.scopes.includes(signal.scope)) {
    return false;
  }
  if (filter.channels && !filter.channels.includes(signal.channel)) {
    return false;
  }
  if (filter.actions && !filter.actions.includes(signal.action)) {
    return false;
  }
  if (filter.valueSchemas && (!signal.valueSchema || !filter.valueSchemas.includes(signal.valueSchema))) {
    return false;
  }
  if (filter.receiver !== undefined && signal.receiver !== filter.receiver) {
    return false;
  }
  return !filter.context || matchesPhiSignalRuntimeContext(filter.context, partition.context);
}

/**
 * The emission path a pending signal is coalesced on.
 *
 * A route is a sender addressing a channel and action, which is what this reconstructs: `routeKey`
 * names the declaration but never travels on the wire, so this is the closest identity a receiver
 * can be given. Two sends along the same path while the receiver is absent are one wait, and the
 * later value is the one worth keeping. A `form-field` value is the exception: writes to two fields
 * share a path and neither replaces the other, so the field is part of the key.
 */
function resolvePhiPendingSignalKey(signal: PhiSignal) {
  const key = `${signal.sender ?? "-"}|${signal.scope}|${signal.channel}|${signal.action}`;
  return signal.valueSchema === PHI_SIGNAL_VALUE_SCHEMAS.formField && isPhiRecord(signal.value)
    ? `${key}|${String((signal.value as Record<string, unknown>).fieldKey)}`
    : key;
}

function deliverPhiSignalNow(deliveryPartition: PhiSignalRuntimePartition, signal: PhiSignal) {
  for (const listener of deliveryPartition.listeners) {
    listener(signal);
  }
}

/*
 * Partitions whose pending queue is already watched.
 *
 * The flush hangs off `instanceSubscribers`, which both a registering instance and a subscribing
 * listener already notify -- the two halves of becoming usable, in whichever order a widget's
 * effects happen to run. Subscribing lazily keeps a partition that never defers anything free of it.
 *
 * The flush runs once the current task's effects are through, never in the middle of them. A widget
 * subscribes several listeners in one commit, and the first one used to release the held signal to
 * whoever had subscribed so far: the Edit user form registered its address in the Form frame, loaded
 * its descriptor a chunk later, and the descriptor's Form binding -- listening for its Controller --
 * took the row action that its `recordOpen` listener, one effect further down, never saw. The form
 * stayed in its skeleton on every first open. Deferred by a microtask, the flush sees every listener
 * that the same commit mounted, as delivery already does for `emitPhiSignal`.
 */
const watchedPhiSignalPartitions = new WeakSet<PhiSignalRuntimePartition>();
const scheduledPhiSignalFlushes = new WeakSet<PhiSignalRuntimePartition>();

function watchPhiSignalPartition(partition: PhiSignalRuntimePartition) {
  if (watchedPhiSignalPartitions.has(partition)) {
    return;
  }
  watchedPhiSignalPartitions.add(partition);
  partition.instanceSubscribers.add(() => schedulePendingPhiSignalFlush(partition));
}

function schedulePendingPhiSignalFlush(partition: PhiSignalRuntimePartition) {
  if (scheduledPhiSignalFlushes.has(partition)) {
    return;
  }
  scheduledPhiSignalFlushes.add(partition);
  queueMicrotask(() => {
    scheduledPhiSignalFlushes.delete(partition);
    flushPendingPhiSignals(partition);
  });
}

function holdPhiSignal(
  deliveryPartition: PhiSignalRuntimePartition,
  receiver: PhiSignalAddress,
  signal: PhiSignal,
) {
  let byRoute = deliveryPartition.pendingSignals.get(receiver);
  if (!byRoute) {
    byRoute = new Map();
    deliveryPartition.pendingSignals.set(receiver, byRoute);
  }
  const key = resolvePhiPendingSignalKey(signal);
  byRoute.set(key, { signal, queuedAt: byRoute.get(key)?.queuedAt ?? Date.now() });
  watchPhiSignalPartition(deliveryPartition);
  reportPhiReceiverThatNobodyAnswers(deliveryPartition, receiver);
}

/*
 * How long a hold may last before it is worth saying that nobody is behind the address.
 *
 * Long enough for a mount, a chunk and a re-render, short enough to be noticed while the click that
 * caused it is still in mind. Nothing is retried when it elapses -- the flush already runs on every
 * registration -- so the only cost of the wait being wrong is a line in the console.
 */
const PHI_SIGNAL_UNANSWERED_RECEIVER_DELAY_MS = 5_000;

const reportedUnansweredPhiReceivers = new Set<PhiSignalAddress>();

/**
 * A receiver that exists and hears nothing, said out loud.
 *
 * Holding an addressed signal is right when the receiver has not mounted yet, and the flush delivers
 * it the moment it does. But a receiver whose instance is registered while no listener answers for it
 * is a different state entirely: it is finished mounting and it will never hear anything, and the
 * signal waits for a flush that can only ever conclude the same thing again.
 *
 * That is a wiring fault -- a Controller subscribing without naming the address it answers for, which
 * cost an afternoon on the media inspector -- and it looked exactly like nothing at all: no drop, no
 * warning, an empty form and a Save that did nothing. Held is not delivered; where the wait cannot
 * end, it says so.
 *
 * The wait counts from the registration, not from the hold: a signal is often held before its receiver
 * mounts, and a Client that loads lazily subscribes a chunk after it has registered.
 */
function reportPhiReceiverThatNobodyAnswers(
  partition: PhiSignalRuntimePartition,
  receiver: PhiSignalAddress,
) {
  if (process.env.NODE_ENV !== "development" || reportedUnansweredPhiReceivers.has(receiver)) {
    return;
  }
  const check = () => {
    const instance = partition.instances.get(receiver);
    if (
      reportedUnansweredPhiReceivers.has(receiver) ||
      !instance ||
      (partition.receiverListenerCounts.get(receiver) ?? 0) > 0 ||
      !partition.pendingSignals.get(receiver)?.size
    ) {
      return;
    }
    const remaining =
      readPhiSignalInstanceRegisteredAt(instance) + PHI_SIGNAL_UNANSWERED_RECEIVER_DELAY_MS - Date.now();
    if (remaining > 0) {
      setTimeout(check, remaining);
      return;
    }
    reportedUnansweredPhiReceivers.add(receiver);
    console.warn(
      `[phi-signals] ${receiver} is registered but no listener answers for it, so ` +
      `${partition.pendingSignals.get(receiver)?.size ?? 0} signal(s) are held and will not arrive. ` +
      "A listener says which addresses it answers for when it subscribes.",
    );
  };
  setTimeout(check, PHI_SIGNAL_UNANSWERED_RECEIVER_DELAY_MS);
}

function flushPendingPhiSignals(partition: PhiSignalRuntimePartition) {
  if (partition.pendingSignals.size === 0) {
    return;
  }

  for (const [receiver, byRoute] of [...partition.pendingSignals]) {
    for (const [key, pending] of [...byRoute]) {
      // The scope is resolved on the way out, not on the way in: the receiver that turned up while
      // this waited is the one that says which scope it answers in.
      const signal = withPhiSignalReceiverScope(partition, pending.signal);
      const deliverability = resolvePhiSignalDeliverability(partition, signal);
      if (deliverability === "pending") {
        continue;
      }
      byRoute.delete(key);
      if (deliverability !== "deliverable") {
        continue;
      }
      if (process.env.NODE_ENV === "development") {
        console.debug(
          `[phi-signal] ${key} -> ${receiver} delivered after waiting ${Date.now() - pending.queuedAt}ms for its receiver`,
        );
      }
      deliverPhiSignalNow(resolvePhiSignalDeliveryPartition(partition, signal), signal);
    }
    if (byRoute.size === 0) {
      partition.pendingSignals.delete(receiver);
    }
  }
}

/**
 * The scope the receiver answers in, put on the signal before anybody filters by it.
 *
 * A concrete address is registered in exactly one scope, so the scope a sender names is a repetition
 * of something the receiver already states -- and one that could disagree. What a route declared is
 * not consulted; a broadcast keeps its own, because there the scope really is the address.
 */
function withPhiSignalReceiverScope(partition: PhiSignalRuntimePartition, signal: PhiSignal) {
  const receiverScope = resolvePhiSignalReceiverScope(partition, signal.receiver);
  return receiverScope && receiverScope !== signal.scope
    ? { ...signal, scope: receiverScope }
    : signal;
}

/*
 * How much of one route in one second is no longer anybody's doing.
 *
 * Somebody typing produces about ten signals a second on a field, something tied to the frame rate
 * sixty. A circle reaches several hundred in the time it takes to notice the page has stopped
 * responding, so there is an order of magnitude between the two and nothing to tune.
 */
const PHI_SIGNAL_CIRCULATION_WINDOW_MS = 1_000;
const PHI_SIGNAL_CIRCULATION_LIMIT = 200;

let phiSignalCirculationWindowStartedAt = 0;
const phiSignalCirculationCounts = new Map<string, number>();
const reportedCirculatingPhiSignals = new Set<string>();

/**
 * A signal that keeps setting itself off, said out loud.
 *
 * The third thing that can go wrong with a delivery, after an address nobody answers to and a receiver
 * that hears nothing: it arrives, something it reaches sends it again, and the two go round. Nothing is
 * dropped and nothing is held, so neither of the other two notices -- what happens is that the main
 * thread stops. On the Admin Users Page the same two routes were delivered thousands of times in a few
 * seconds because a Form read its own Controller's answer as an instruction; Cancel froze the Overlay,
 * the edit Form never left its skeleton, and the console said nothing at all.
 *
 * It reports and does not intervene. A circle is a fault in the wiring, and a runtime that quietly
 * dropped the signal it decided was one too many would be deciding which wirings are real.
 *
 * Development only, and the call is guarded at its site so the bundler takes the whole thing out of a
 * production build: this counts every delivery, and a page in production must not pay for it.
 */
function reportPhiSignalCirculation(signal: PhiSignal) {
  const now = Date.now();
  if (now - phiSignalCirculationWindowStartedAt > PHI_SIGNAL_CIRCULATION_WINDOW_MS) {
    phiSignalCirculationWindowStartedAt = now;
    phiSignalCirculationCounts.clear();
  }
  const key = `${signal.scope}|${signal.channel}/${signal.action}|` +
    `${signal.sender ?? "anonymous"} -> ${signal.receiver ?? "unaddressed"}`;
  const count = (phiSignalCirculationCounts.get(key) ?? 0) + 1;
  phiSignalCirculationCounts.set(key, count);
  if (count < PHI_SIGNAL_CIRCULATION_LIMIT || reportedCirculatingPhiSignals.has(key)) {
    return;
  }
  reportedCirculatingPhiSignals.add(key);
  console.error(
    `[phi-signals] ${key} was delivered ${count} times within a second, so this signal is setting ` +
    "itself off: something it reaches sends it again. Look for a route wired in a circle, or for a " +
    "receiver answering a Controller that sends the same command back to it. Nothing is being dropped.",
    { correlationId: signal.correlationId },
  );
}

function deliverPhiSignal(partition: PhiSignalRuntimePartition, input: PhiSignal) {
  const signal = withPhiSignalReceiverScope(partition, input);
  const deliveryPartition = resolvePhiSignalDeliveryPartition(partition, signal);
  const deliverability = resolvePhiSignalDeliverability(partition, signal);
  if (deliverability === "deliverable") {
    if (process.env.NODE_ENV !== "production") {
      reportPhiSignalCirculation(signal);
    }
    deliverPhiSignalNow(deliveryPartition, signal);
    return;
  }

  /*
   * A receiver that has not mounted yet keeps the signal instead of losing it.
   *
   * Overlay bodies mount on first open, so a controller that answers a row action addresses a widget
   * that does not exist for another render. Holding the signal until the address is usable is what
   * makes the first click behave like every later one, without a widget knowing anything new.
   */
  if (deliverability === "pending" && signal.receiver != null && signal.receiver !== "broadcast") {
    holdPhiSignal(deliveryPartition, signal.receiver, signal);
    return;
  }

  warnAboutUndeliverablePhiSignal(deliveryPartition, signal);
}

/*
 * Addresses already complained about, so a change signal on every keystroke says it once.
 *
 * Keyed by what makes the fault, not by the value that carried it: a wiring is static, so the set is
 * bounded by the number of wrong routes on the page -- which is the number somebody is about to fix.
 */
const reportedUndeliverablePhiSignals = new Set<string>();

/**
 * What was thrown away, said out loud.
 *
 * `pending` is a receiver that has not mounted yet and is held; `undeliverable` is a fault -- an
 * address nothing answers to, or one answering in a different scope -- and it is dropped. Silently,
 * until now, which is how the same mistake cost an afternoon four times: a Select that would not
 * disable, an Overlay that would not open, Undo and Redo that did nothing when pressed. Every one of
 * them was one of these lines, and none of them was printed.
 *
 * It says it on a live page too. Nothing is drawn, so a visitor sees nothing; and a wiring that names
 * an address nobody answers to is not a state a Site is meant to be in.
 */
function warnAboutUndeliverablePhiSignal(
  deliveryPartition: PhiSignalRuntimePartition,
  signal: PhiSignal,
) {
  if (signal.receiver == null) {
    return;
  }
  const key = `${signal.receiver}|${signal.scope}|${signal.channel}|${signal.action}`;
  if (reportedUndeliverablePhiSignals.has(key)) {
    return;
  }
  reportedUndeliverablePhiSignals.add(key);
  const registered = signal.receiver === "broadcast"
    ? null
    : deliveryPartition.instances.get(signal.receiver);
  console.warn(
    `[phi-signals] Dropped ${signal.channel}/${signal.action} to ${signal.receiver}: ` +
    (signal.receiver === "broadcast"
      ? `nothing may be broadcast in "${signal.scope}" scope.`
      : registered
        ? `sent in "${signal.scope}" scope, but the receiver is registered in "${registered.scope}". ` +
          "A receiver hears only in the scope it registered under."
        : `no receiver is registered at that address in "${signal.scope}" scope.`),
    { sender: signal.sender ?? null },
  );
}

export function subscribePhiSignals(
  partition: PhiSignalRuntimePartition,
  listener: (signal: PhiSignal) => void,
  filter?: PhiSignalFilter,
  readyReceiver?: PhiSignalAddress | readonly PhiSignalAddress[] | null,
) {
  const wrappedListener = (signal: PhiSignal) => {
    if (matchesPhiSignalFilter(partition, signal, filter)) {
      listener(signal);
    }
  };
  partition.listeners.add(wrappedListener);
  /*
   * One listener may answer for several addresses.
   *
   * A Command Toolbar is the case that asks for it: it listens once and answers for its own address
   * and for every button inside it, each of which is addressed separately. Naming only one of them
   * left the others registered but unheard -- an addressed signal to them was held forever, which is
   * why a Save button never learned it should read "Create" and Undo never learned it was disabled.
   */
  const receiverCandidate = readyReceiver === undefined ? filter?.receiver : readyReceiver;
  const receivers = (Array.isArray(receiverCandidate) ? receiverCandidate : [receiverCandidate])
    .filter((candidate): candidate is PhiSignalAddress =>
      typeof candidate === "string" && candidate !== "broadcast");
  for (const receiver of receivers) {
    partition.receiverListenerCounts.set(
      receiver,
      (partition.receiverListenerCounts.get(receiver) ?? 0) + 1,
    );
  }
  if (receivers.length > 0) {
    for (const subscriber of partition.instanceSubscribers) subscriber();
  }

  return () => {
    partition.listeners.delete(wrappedListener);
    for (const receiver of receivers) {
      const remaining = (partition.receiverListenerCounts.get(receiver) ?? 1) - 1;
      if (remaining > 0) partition.receiverListenerCounts.set(receiver, remaining);
      else partition.receiverListenerCounts.delete(receiver);
    }
    if (receivers.length > 0) {
      for (const subscriber of partition.instanceSubscribers) subscriber();
    }
  };
}

export function inferPhiSignalValueType(value: PhiSignalValue): PhiSignalValueType {
  if (value == null) {
    return "none";
  }
  if (typeof value === "boolean") {
    return "boolean";
  }
  if (typeof value === "number") {
    return "number";
  }
  if (Array.isArray(value)) {
    /*
     * An empty array holds no number to infer `number[]` from, and `every` over nothing is true. The
     * lists sent without a stated type are identity lists -- a selection, a set of keys -- so an empty
     * one is read as the empty case of those; a sender of numbers states `number[]` itself, as the
     * Multi Select does.
     */
    return value.length > 0 && value.every((item) => typeof item === "number") ? "number[]" : "string[]";
  }
  if (typeof value === "object") {
    return "json";
  }
  return "string";
}

function createPhiSignal(signal: PhiSignalInput): PhiSignal {
  const value = signal.value ?? null;
  const valueType = signal.valueType ?? inferPhiSignalValueType(value);
  const valueSchema = valueType === "json" ? readPhiSignalValueSchema(signal.valueSchema) : null;

  return {
    ...signal,
    value,
    valueType,
    valueSchema,
    originId: signal.originId ?? runtimeOriginId,
    correlationId: signal.correlationId ?? createPhiSignalCorrelationId(),
    timestamp: signal.timestamp ?? Date.now(),
  };
}

export function emitPhiSignal(
  partition: PhiSignalRuntimePartition,
  signal: PhiSignalInput,
) {
  const resolvedSignal = createPhiSignal(signal);
  queueMicrotask(() => {
    deliverPhiSignal(partition, resolvedSignal);
  });
}

export function usePhiSignalDispatcher(): PhiSignalDispatch {
  const partition = usePhiSignalRuntimePartition();
  return useCallback((signal: PhiSignalInput) => {
    emitPhiSignal(partition, signal);
  }, [partition]);
}

function listKey(list: readonly unknown[] | undefined) {
  return list ? list.map(String).join("\u0001") : "";
}

/**
 * A filter's content as one string, so that an effect can depend on what a filter says rather than on
 * which object says it.
 *
 * Callers write the filter as a literal -- `{ scopes: ["page"], channels: [...], receiver }` -- and a
 * literal is a new object every render. Keyed on the object, the subscription below was torn down and
 * made again on every render of every Controller, and each re-subscription with a receiver flushed the
 * partition's pending signals once more. Equality by content, decided here once, lets a caller write
 * what it means.
 */
function filterKey(filter: PhiSignalFilter | null | undefined) {
  if (filter === null) return "null";
  if (filter === undefined) return "";
  const context = filter.context;
  return [
    listKey(filter.scopes), listKey(filter.channels), listKey(filter.actions), listKey(filter.valueSchemas),
    filter.receiver === undefined ? "" : String(filter.receiver),
    context ? [context.siteKey, context.area, context.pageKey, context.regionKey, context.slotKey].map(String).join("\u0001") : "",
  ].join("\u0002");
}

function receiverKey(receiver: PhiSignalAddress | readonly PhiSignalAddress[] | null | undefined) {
  if (receiver == null) return receiver === null ? "null" : "";
  return Array.isArray(receiver) ? `[${listKey(receiver)}]` : String(receiver);
}

export function usePhiSignalListener(
  handler: (signal: PhiSignal) => void,
  filter?: PhiSignalFilter | null,
  readyReceiver?: PhiSignalAddress | readonly PhiSignalAddress[] | null,
) {
  const partition = usePhiSignalRuntimePartition();
  const handleSignal = useEffectEvent((signal: PhiSignal) => {
    handler(signal);
  });
  const filterContent = filterKey(filter);
  const receiverContent = receiverKey(readyReceiver);
  // The same filter in a new object is the same subscription (filterKey above); the keys stand for them.
  const stableFilter = useMemo(() => filter, [filterContent]); // eslint-disable-line react-hooks/exhaustive-deps
  const stableReceiver = useMemo(() => readyReceiver, [receiverContent]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (stableFilter === null) {
      return undefined;
    }
    return subscribePhiSignals(partition, handleSignal, stableFilter, stableReceiver);
  }, [stableFilter, partition, stableReceiver]);
}
