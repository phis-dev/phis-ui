import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import {
  PHI_ADMIN_CREDENTIALS_TABLE_RESOURCE_KEY,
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
      {
        resourceKey: PHI_ADMIN_CREDENTIALS_TABLE_RESOURCE_KEY,
        title: "Credentials",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "Id", type: "string", required: true },
          { key: "label", title: "Label", type: "string", required: true },
          { key: "kind", title: "Kind key", type: "string", required: true },
          { key: "kindLabel", title: "Kind", type: "string" },
          { key: "addonId", title: "Add-on id", type: "string", required: true },
          { key: "addonName", title: "Add-on", type: "string" },
          // `active`, `withdrawn`, or `unused` (active and never bound).
          { key: "status", title: "Status", type: "string", required: true },
          { key: "version", title: "Version", type: "number" },
          { key: "rotatedAt", title: "Last rotated", type: "datetime" },
          { key: "lastReadAt", title: "Last used", type: "datetime" },
          { key: "boundLabel", title: "Used by", type: "string" },
          { key: "sharedWith", title: "Shared with", type: "json" },
          { key: "publicFields", title: "Public fields", type: "string" },
          { key: "replaceDisabled", title: "Cannot be replaced", type: "boolean" },
          { key: "withdrawDisabled", title: "Cannot be withdrawn", type: "boolean" },
          { key: "deleteDisabled", title: "Cannot be deleted", type: "boolean" },
          { key: "shareDisabled", title: "Cannot be shared", type: "boolean" },
        ],
        query: {
          search: true,
          filterFields: ["status"],
          sorting: "none",
          pagination: "none",
        },
        actions: [
          {
            key: "delete",
            title: "Delete",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
            disabledWhen: { source: "row", valuePath: "deleteDisabled", operator: "truthy" },
          },
        ],
      },
    ],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
