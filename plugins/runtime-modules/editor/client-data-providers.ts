"use client";

import type { PhiRuntimeModuleDataProviderClientDefinition } from "../contracts";
import {
  PHI_EDITOR_RELEASES_DATA_PROVIDER_KEY,
  PHI_EDITOR_RUNTIME_MODULE_ID,
  PHI_EDITOR_TEXTS_DATA_PROVIDER_KEY,
} from "./ids";

export const PHI_EDITOR_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS = [
  {
    key: PHI_EDITOR_RELEASES_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_EDITOR_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/releases-table")).PhiEditorReleasesTableProviderClient,
  },
  {
    key: PHI_EDITOR_TEXTS_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_EDITOR_RUNTIME_MODULE_ID,
    loadLive: async () =>
      (await import("./services/texts-table")).PhiEditorTextsTableProviderClient,
  },
] as const satisfies readonly PhiRuntimeModuleDataProviderClientDefinition[];
