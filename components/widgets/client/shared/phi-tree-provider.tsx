"use client";

import {
  isPhiRuntimeDataProviderKey,
  type PhiRuntimeDataProviderKey,
} from "../../../../types/runtime-data-provider";
import type {
  PhiTreeProviderMutationRequest,
  PhiTreeProviderMutationResult,
  PhiTreeProviderQueryRequest,
  PhiTreeProviderQueryResult,
  PhiTreeProviderResourceDescriptor,
  PhiTreeSourceBinding,
} from "../../../../types/tree-widget";
import { createPhiProviderRegistry } from "./phi-provider-registry";

export type PhiTreeProviderRegistration = {
  key: PhiRuntimeDataProviderKey;
  resources: readonly PhiTreeProviderResourceDescriptor[];
  query: (request: PhiTreeProviderQueryRequest) => Promise<PhiTreeProviderQueryResult>;
  mutate?: (request: PhiTreeProviderMutationRequest) => Promise<PhiTreeProviderMutationResult>;
};

const treeProviders = createPhiProviderRegistry<PhiTreeProviderRegistration>("Tree", assertPhiTreeProviderRegistration);
export const createPhiTreeProviderClient = treeProviders.createClient;
export const PhiTreeProviderClient = treeProviders.Client;
export const PhiTreeProviderIsolationBoundary = treeProviders.IsolationBoundary;

function assertPhiTreeProviderRegistration(registration: PhiTreeProviderRegistration) {
  if (!isPhiRuntimeDataProviderKey(registration.key)) {
    throw new Error(`Invalid Tree provider key "${registration.key}".`);
  }
  if (!registration.resources.length) {
    throw new Error(`Tree provider "${registration.key}" has no resources.`);
  }
  const keys = new Set<string>();
  for (const resource of registration.resources) {
    if (!resource.resourceKey.trim() || keys.has(resource.resourceKey)) {
      throw new Error(`Tree provider "${registration.key}" has an empty or duplicate resource key.`);
    }
    keys.add(resource.resourceKey);
  }
}

export function usePhiTreeProvider(source: PhiTreeSourceBinding | null) {
  const registry = treeProviders.useRegistry();
  const provider = source ? registry.get(source.providerKey) ?? null : null;
  const resource = provider?.resources.find((candidate) => candidate.resourceKey === source?.resourceKey) ?? null;
  return {
    provider,
    resource,
    bindingError: !source
      ? "Tree data provider is not configured."
      : !provider
        ? `Tree provider "${source.providerKey}" is not available from the active runtime modules.`
        : !resource
          ? `Tree resource "${source.resourceKey}" is not declared by provider "${source.providerKey}".`
          : null,
  };
}
