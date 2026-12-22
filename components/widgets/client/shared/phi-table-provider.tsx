"use client";

import {
  isPhiRuntimeDataProviderKey,
  type PhiRuntimeDataProviderKey,
} from "../../../../types/runtime-data-provider";
import {
  PhiTableProviderError,
  readPhiTableProviderMutationResult,
  type PhiTableProviderMutationRequest,
  type PhiTableProviderMutationResult,
  type PhiTableProviderRecordRequest,
  type PhiTableProviderQueryRequest,
  type PhiTableProviderQueryResult,
  type PhiTableProviderResourceDescriptor,
} from "../../../../types/table-widget";
import type { PhiProviderResourceSource } from "../../../../types/runtime-data-provider";
import { createPhiProviderRegistry } from "./phi-provider-registry";

export type PhiTableProviderRegistration = {
  key: PhiRuntimeDataProviderKey;
  resources: readonly PhiTableProviderResourceDescriptor[];
  query: (request: PhiTableProviderQueryRequest) => Promise<PhiTableProviderQueryResult>;
  readRecord?: (request: PhiTableProviderRecordRequest) => Promise<Record<string, unknown>>;
  mutate?: (request: PhiTableProviderMutationRequest) => Promise<PhiTableProviderMutationResult>;
};

const tableProviders = createPhiProviderRegistry<PhiTableProviderRegistration>(
  "table",
  assertPhiTableProviderRegistration,
);
export const createPhiTableProviderClient = tableProviders.createClient;
export const PhiTableProviderClient = tableProviders.Client;
export const PhiTableProviderIsolationBoundary = tableProviders.IsolationBoundary;

function assertPhiTableProviderRegistration(registration: PhiTableProviderRegistration) {
  if (!isPhiRuntimeDataProviderKey(registration.key)) {
    throw new Error(`Invalid table provider key "${registration.key}".`);
  }
  if (registration.resources.length === 0) {
    throw new Error(`Table provider "${registration.key}" has no resources.`);
  }
  const keys = new Set<string>();
  for (const resource of registration.resources) {
    if (!resource.resourceKey.trim() || keys.has(resource.resourceKey)) {
      throw new Error(`Table provider "${registration.key}" has an empty or duplicate resource key.`);
    }
    keys.add(resource.resourceKey);
    /*
     * A capability that answers nothing is worse than one that was never offered: the record Widget
     * binds, the author sees a Provider that says it can do this, and the failure arrives later and
     * reads like missing data. The static Table Provider carried exactly that shape until the Widget
     * asked, so the registration says it here instead.
     */
    if (resource.recordRead === true && !registration.readRecord) {
      throw new Error(
        `Table provider "${registration.key}" declares recordRead on resource "${resource.resourceKey}" but has no readRecord.`,
      );
    }
  }
}

export function usePhiTableProvider(source: PhiProviderResourceSource | null) {
  const registry = tableProviders.useRegistry();
  const provider = source ? registry.get(source.providerKey) ?? null : null;
  const resource = provider?.resources.find((candidate) =>
    candidate.resourceKey === source?.resourceKey) ?? null;

  return {
    provider,
    resource,
    bindingError: !source
      ? "Table data provider is not configured."
      : !provider
        ? `Table provider "${source.providerKey}" is not available from the active runtime modules.`
        : !resource
          ? `Table resource "${source.resourceKey}" is not declared by provider "${source.providerKey}".`
        : null,
  };
}

/** A mutation as a Widget states it: the source it is bound to adds the resource, its params and the abort. */
export type PhiTableProviderMutationInput<
  TRequest extends PhiTableProviderMutationRequest = PhiTableProviderMutationRequest,
> = TRequest extends unknown ? Omit<TRequest, "resourceKey" | "params" | "signal"> : never;

/**
 * One mutation through a bound source's Provider Client, and its answer read strictly: a Provider without
 * `mutate` is read-only, and an answer outside `PhiTableProviderMutationResult` is the Provider's failure,
 * not an accepted change. What the answer then means for what is on screen -- rows patched, a view read
 * again, a dialog closed -- is the caller's: the Table's Binding and the record Widget both ask here.
 */
export async function requestPhiTableProviderMutation(
  provider: PhiTableProviderRegistration,
  source: PhiProviderResourceSource,
  request: PhiTableProviderMutationInput,
  signal: AbortSignal,
): Promise<PhiTableProviderMutationResult> {
  if (!provider.mutate) {
    throw new PhiTableProviderError("provider-read-only", `Table Provider "${source.providerKey}" is read-only.`);
  }
  const result = readPhiTableProviderMutationResult(await provider.mutate({
    ...request,
    resourceKey: source.resourceKey,
    params: source.params,
    signal,
  } as PhiTableProviderMutationRequest));
  if (!result) {
    throw new PhiTableProviderError("invalid-mutation-result", "Table Provider returned an invalid mutation result.");
  }
  return result;
}
