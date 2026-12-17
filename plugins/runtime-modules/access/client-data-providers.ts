"use client";

import type { PhiRuntimeModuleDataProviderClientDefinition } from "../contracts";
import { PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS, PHI_ACCESS_RUNTIME_MODULE_ID } from "./ids";

export const PHI_ACCESS_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS = [
  {
    key: PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS.table,
    ownerModuleId: PHI_ACCESS_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/table")).PhiAccessTableProviderClient,
  },
] satisfies readonly PhiRuntimeModuleDataProviderClientDefinition[];
