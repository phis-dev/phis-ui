import type { ComponentType } from "react";

import type { PhiRuntimeModuleId } from "./cms-module-descriptors";

/**
 * A payment checkout adapter's name inside its Module: lower-case words joined by hyphens
 * (`embedded-checkout`). The Module id is the namespace, so the key carries none.
 */
export type PhiPaymentCheckoutAdapterKey = string;

/** What an adapter is addressed by: its Module and its key. Two Modules may use one key. */
export type PhiPaymentCheckoutAdapterId = `${string}#${string}`;

export function isPhiPaymentCheckoutAdapterKey(value: unknown): value is PhiPaymentCheckoutAdapterKey {
  return typeof value === "string" && value.length <= 64 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(value);
}

export function phiPaymentCheckoutAdapterId(
  moduleId: PhiRuntimeModuleId,
  key: PhiPaymentCheckoutAdapterKey,
): PhiPaymentCheckoutAdapterId {
  return `${moduleId}#${key}`;
}

/** The Server half, in the Module definition's `paymentCheckoutAdapters`. The Module owns it. */
export type PhiPaymentCheckoutAdapterDescriptor = {
  key: PhiPaymentCheckoutAdapterKey;
};

/**
 * What the adapter's component is given. `parameters` is what the payment provider's plan carried
 * (client-safe, short-lived values); `expiresAt` is when the open payment ends, or null.
 *
 * `onComplete` says the buyer finished inside the component; it is no proof of payment, the caller
 * re-reads the order. `onError` says the form could not be shown or broke, in words for the buyer.
 */
export type PhiPaymentCheckoutAdapterProps = {
  parameters: Readonly<Record<string, string>>;
  expiresAt: string | null;
  locale: string;
  onComplete: () => void;
  onError: (message: string) => void;
};

export type PhiPaymentCheckoutAdapterClient = {
  key: PhiPaymentCheckoutAdapterKey;
  Checkout: ComponentType<PhiPaymentCheckoutAdapterProps>;
};

/** The Client half, per Module in `phiModuleClientContributions`; `load` is a lazy `import()`. */
export type PhiPaymentCheckoutAdapterClientDefinition = {
  key: PhiPaymentCheckoutAdapterKey;
  load: () => Promise<PhiPaymentCheckoutAdapterClient>;
};

/** A definition placed in a manifest, with the Module that contributed it. */
export type PhiPaymentCheckoutAdapterClientEntry = PhiPaymentCheckoutAdapterClientDefinition & {
  moduleId: PhiRuntimeModuleId;
};

/** The part of a provider's `provider-ui` plan the mount reads. */
export type PhiPaymentCheckoutPlan = {
  moduleId: PhiRuntimeModuleId;
  adapterKey: PhiPaymentCheckoutAdapterKey;
  parameters: Readonly<Record<string, string>>;
  expiresAt: string | null;
};

/** The Module an adapter id belongs to. */
export function phiPaymentCheckoutAdapterModuleId(id: PhiPaymentCheckoutAdapterId): PhiRuntimeModuleId {
  return id.slice(0, id.lastIndexOf("#")) as PhiRuntimeModuleId;
}
