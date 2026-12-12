"use client";

import type { PhiRuntimeModuleDataProviderClientDefinition } from "../contracts";
import { PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS, PHI_ADMIN_RUNTIME_MODULE_ID } from "./ids";

export const PHI_ADMIN_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS = [
  {
    key: PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.credentials,
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/credentials-table")).PhiAdminCredentialsTableProviderClient,
  },
] satisfies readonly PhiRuntimeModuleDataProviderClientDefinition[];
