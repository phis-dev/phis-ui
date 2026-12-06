"use client";

import type { PhiRuntimeModuleDataProviderClientDefinition } from "../contracts";
import { PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS, PHI_TAXES_RUNTIME_MODULE_ID } from "./ids";

export const PHI_TAXES_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS = [
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.rates,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/rates-table")).PhiTaxesRatesTableProviderClient,
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.changes,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/changes-table")).PhiTaxesChangesTableProviderClient,
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.sources,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/sources-table")).PhiTaxesSourcesTableProviderClient,
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.transactions,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/transactions-table")).PhiTaxesTransactionsTableProviderClient,
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.report,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/report-table")).PhiTaxesReportTableProviderClient,
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.recordings,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/recordings-table")).PhiTaxesRecordingsTableProviderClient,
  },
  {
    key: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.profiles,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    loadLive: async () => (await import("./services/profiles-options")).PhiTaxesProfilesOptionsProviderClient,
  },
] satisfies readonly PhiRuntimeModuleDataProviderClientDefinition[];
