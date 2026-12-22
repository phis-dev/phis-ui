"use client";

import { Component, Suspense, use, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";

import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import {
  phiPaymentCheckoutAdapterId,
  type PhiPaymentCheckoutAdapterClient,
  type PhiPaymentCheckoutAdapterKey,
  type PhiPaymentCheckoutPlan,
} from "../../types/payments";
import { usePhiRuntimeModuleState } from "./runtime-module-context";
import {
  useOptionalPhiRuntimeModulePaymentCheckoutAdapterClientManifest,
  type PhiRuntimeModulePaymentCheckoutAdapterClientManifest,
} from "./runtime-module-payment-checkout-adapter-client-manifest";

const EMPTY_PAYMENT_CHECKOUT_ADAPTER_MANIFEST: PhiRuntimeModulePaymentCheckoutAdapterClientManifest = new Map();
const adapterPromiseByLoader = new WeakMap<
  () => Promise<PhiPaymentCheckoutAdapterClient>,
  Promise<PhiPaymentCheckoutAdapterClient>
>();
/*
 * Loaders whose load failed. Their promise stays cached until the failure reached a boundary: dropped on
 * rejection, the render React repeats for it would start a new load, and so on without end.
 */
const failedAdapterLoaders = new Set<() => Promise<PhiPaymentCheckoutAdapterClient>>();

function forgetFailedAdapterLoads() {
  for (const loader of failedAdapterLoaders) adapterPromiseByLoader.delete(loader);
  failedAdapterLoaders.clear();
}

/**
 * The adapter a Module's payment provider offers, loaded on first use. Suspends while it loads; throws
 * where the Module is not active, declares no such adapter, or the Site did not install its Client.
 */
export function usePhiPaymentCheckoutAdapter(
  moduleId: PhiRuntimeModuleId,
  adapterKey: PhiPaymentCheckoutAdapterKey,
): PhiPaymentCheckoutAdapterClient {
  const manifest =
    useOptionalPhiRuntimeModulePaymentCheckoutAdapterClientManifest() ?? EMPTY_PAYMENT_CHECKOUT_ADAPTER_MANIFEST;
  const runtimeModuleState = usePhiRuntimeModuleState();
  const id = phiPaymentCheckoutAdapterId(moduleId, adapterKey);
  if (!runtimeModuleState.paymentCheckoutAdapterDescriptorsById.has(id)) {
    throw new Error(`Payment checkout adapter "${id}" is not available from the active runtime modules.`);
  }
  const definition = manifest.get(id);
  if (!definition) {
    throw new Error(`Payment checkout adapter "${id}" has no Client loader in the active manifest.`);
  }
  const loader = definition.load;
  let promise = adapterPromiseByLoader.get(loader);
  if (!promise) {
    promise = loader();
    adapterPromiseByLoader.set(loader, promise);
    promise.catch(() => failedAdapterLoaders.add(loader));
  }
  const adapter = use(promise);
  if (adapter.key !== adapterKey) {
    throw new Error(`Payment checkout adapter loader for "${id}" returned "${adapter.key}".`);
  }
  return adapter;
}

export type PhiPaymentCheckoutMountProps = {
  plan: PhiPaymentCheckoutPlan;
  locale: string;
  /** The buyer finished inside the form. Not proof of payment: re-read the order. */
  onComplete: () => void;
  /** The form could not be loaded, or broke. A message for the buyer; the caller offers a retry. */
  onError: (message: string) => void;
};

function PhiPaymentCheckoutAdapterHost({ plan, locale, onComplete, onError }: PhiPaymentCheckoutMountProps) {
  const { Checkout } = usePhiPaymentCheckoutAdapter(plan.moduleId, plan.adapterKey);
  return (
    <Checkout
      parameters={plan.parameters}
      expiresAt={plan.expiresAt}
      locale={locale}
      onComplete={onComplete}
      onError={onError}
    />
  );
}

/** A failed lookup or load is the caller's `onError`, not a crashed page. */
class PhiPaymentCheckoutErrorBoundary extends Component<
  { onError: (message: string) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    // The next mount loads again.
    forgetFailedAdapterLoads();
    this.props.onError(error.message);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Draws the provider's checkout form for a `provider-ui` plan, in place.
 *
 * One form per plan: a changed plan (another module, adapter, parameters or expiry) mounts a fresh
 * one, and the adapter's component tears its form down on unmount, which StrictMode's second mount
 * also does. The callbacks may change between renders without remounting the form.
 *
 * After `onError` the mount draws nothing. A retry mounts it anew (another `key`, or unmounted in between),
 * which loads a failed adapter again.
 */
export function PhiPaymentCheckoutMount(props: PhiPaymentCheckoutMountProps) {
  const { plan } = props;
  const callbacks = useRef({ onComplete: props.onComplete, onError: props.onError });
  useEffect(() => {
    callbacks.current = { onComplete: props.onComplete, onError: props.onError };
  });
  const [stable] = useState(() => ({
    onComplete: () => callbacks.current.onComplete(),
    onError: (message: string) => callbacks.current.onError(message),
  }));
  const planKey = JSON.stringify([plan.moduleId, plan.adapterKey, plan.parameters, plan.expiresAt]);
  return (
    <PhiPaymentCheckoutErrorBoundary key={planKey} onError={stable.onError}>
      <Suspense fallback={null}>
        <PhiPaymentCheckoutAdapterHost
          plan={plan}
          locale={props.locale}
          onComplete={stable.onComplete}
          onError={stable.onError}
        />
      </Suspense>
    </PhiPaymentCheckoutErrorBoundary>
  );
}
