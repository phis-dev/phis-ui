"use client";

import type { ReactNode } from "react";

import {
  phiPaymentCheckoutAdapterId,
  type PhiPaymentCheckoutAdapterClientEntry,
  type PhiPaymentCheckoutAdapterId,
} from "../../types/payments";
import {
  createPhiRuntimeModuleClientManifestContext,
  extendPhiRuntimeModuleClientManifest,
} from "./runtime-module-client-manifest-context";

export type PhiRuntimeModulePaymentCheckoutAdapterClientManifest = ReadonlyMap<
  PhiPaymentCheckoutAdapterId,
  PhiPaymentCheckoutAdapterClientEntry
>;

const EMPTY_PAYMENT_CHECKOUT_ADAPTER_MANIFEST: PhiRuntimeModulePaymentCheckoutAdapterClientManifest = new Map();

/*
 * Not mounted means no payment checkout adapters, rather than an error: no first-party Area carries
 * one, they come with an installed provider package's door. A caller asking for one still fails
 * below, naming the adapter it could not find.
 */
const paymentCheckoutAdapterClientManifest = createPhiRuntimeModuleClientManifestContext<
  PhiRuntimeModulePaymentCheckoutAdapterClientManifest
>("Payment checkout adapter Client manifest is not mounted.");

/** The manifest the nearest boundary or Module door provides, or null; a door extends it. */
export const useOptionalPhiRuntimeModulePaymentCheckoutAdapterClientManifest =
  paymentCheckoutAdapterClientManifest.useOptionalManifest;

export function createPhiRuntimeModulePaymentCheckoutAdapterClientManifest(
  entries: readonly PhiPaymentCheckoutAdapterClientEntry[],
): PhiRuntimeModulePaymentCheckoutAdapterClientManifest {
  return extendPhiRuntimeModulePaymentCheckoutAdapterClientManifest(new Map(), entries);
}

export function extendPhiRuntimeModulePaymentCheckoutAdapterClientManifest(
  base: PhiRuntimeModulePaymentCheckoutAdapterClientManifest,
  entries: readonly PhiPaymentCheckoutAdapterClientEntry[],
): PhiRuntimeModulePaymentCheckoutAdapterClientManifest {
  return extendPhiRuntimeModuleClientManifest(
    base,
    entries.map((entry) => [phiPaymentCheckoutAdapterId(entry.moduleId, entry.key), entry] as const),
    (id) => `Duplicate payment checkout adapter Client loader for "${id}".`,
  );
}

export function PhiRuntimeModulePaymentCheckoutAdapterClientManifestProvider({
  manifest,
  children,
}: {
  manifest?: PhiRuntimeModulePaymentCheckoutAdapterClientManifest;
  children: ReactNode;
}) {
  return (
    <paymentCheckoutAdapterClientManifest.Provider manifest={manifest ?? EMPTY_PAYMENT_CHECKOUT_ADAPTER_MANIFEST}>
      {children}
    </paymentCheckoutAdapterClientManifest.Provider>
  );
}
