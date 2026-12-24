"use client";

import type { PhiRuntimeModuleDataProviderClientDefinition } from "../contracts";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";

export const PHI_AUTH_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS = [
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.installations,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/installations-table"))
        .PhiAuthInstallationsTableProviderClient,
  },
] satisfies readonly PhiRuntimeModuleDataProviderClientDefinition[];

/** The account's own sessions, linked providers, passkeys and recovery codes are read where the account is: the App, not the Admin. */
export const PHI_AUTH_APP_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS = [
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/sessions-table"))
        .PhiAuthSessionsTableProviderClient,
  },
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.identities,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/identities-table"))
        .PhiAuthIdentitiesTableProviderClient,
  },
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.passkeys,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/passkeys-table"))
        .PhiAuthPasskeysTableProviderClient,
  },
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.memberTokens,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/member-tokens-table"))
        .PhiAuthMemberTokensTableProviderClient,
  },
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/recovery-codes-table"))
        .PhiAuthRecoveryCodesTableProviderClient,
  },
] satisfies readonly PhiRuntimeModuleDataProviderClientDefinition[];
