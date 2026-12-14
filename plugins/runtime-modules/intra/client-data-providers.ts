"use client";

import type { PhiRuntimeModuleDataProviderClientDefinition } from "../contracts";
import {
  PHI_INTRA_CREDENTIALS_DATA_PROVIDER_KEY,
  PHI_INTRA_ENTITLEMENT_PRODUCTS_DATA_PROVIDER_KEY,
  PHI_INTRA_ENTITLEMENTS_DATA_PROVIDER_KEY,
  PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY,
  PHI_INTRA_RUNTIME_MODULE_ID,
} from "./ids";

export const PHI_INTRA_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS = [
  {
    key: PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/products-table")).PhiIntraProductsTableProviderClient,
  },
  {
    key: PHI_INTRA_ENTITLEMENTS_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/entitlements-table")).PhiIntraEntitlementsTableProviderClient,
  },
  {
    key: PHI_INTRA_ENTITLEMENT_PRODUCTS_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/entitlements-table")).PhiIntraEntitlementProductsOptionsProviderClient,
  },
  {
    key: PHI_INTRA_CREDENTIALS_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/credentials-table")).PhiIntraCredentialsTableProviderClient,
  },
] as const satisfies readonly PhiRuntimeModuleDataProviderClientDefinition[];
