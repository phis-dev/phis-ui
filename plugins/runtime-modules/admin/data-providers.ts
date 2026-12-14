import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import { PHI_CREDENTIALS_TABLE_RESOURCES } from "../../../components/secrets/credentials-page/table-resources";
import {
  PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_ADMIN_RUNTIME_MODULE_ID,
} from "./ids";

/**
 * The Site's operator-managed credentials (secret instances) over Core's Admin routes
 * (`/api/site/admin/secrets`, phis-server). One row per instance, never a secret value: the metadata Core
 * lists and the Public fields. Every write is Core's to allow; the page only offers what the row shows is
 * possible (a bound instance cannot be deleted, a withdrawn one not replaced).
 */
export const PHI_ADMIN_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.credentials,
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Credentials",
    description: "The Site's operator-managed credentials of its Add-ons.",
    resources: [
      ...PHI_CREDENTIALS_TABLE_RESOURCES,
    ],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
