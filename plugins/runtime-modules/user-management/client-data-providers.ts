"use client";

import type { PhiRuntimeModuleDataProviderClientDefinition } from "../contracts";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID } from "./ids";

export const PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS = [
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("../../../plugins/runtime-modules/user-management/services/table"))
        .PhiUserManagementTableProviderClient,
  },
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.usersAccess,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/users-access-table")).PhiUserManagementUsersAccessTableProviderClient,
  },
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grants,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/grants-table")).PhiUserManagementGrantsTableProviderClient,
  },
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderOptions,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/grant-options")).PhiUserManagementLadderOptionsProviderClient,
  },
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderLevelOptions,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/grant-options")).PhiUserManagementLadderLevelOptionsProviderClient,
  },
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderDutyOptions,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/grant-options")).PhiUserManagementLadderDutyOptionsProviderClient,
  },
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grantCandidates,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/grant-options")).PhiUserManagementGrantCandidatesOptionsProviderClient,
  },
] satisfies readonly PhiRuntimeModuleDataProviderClientDefinition[];
