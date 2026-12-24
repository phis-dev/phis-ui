import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import { PHI_CREDENTIALS_TABLE_RESOURCES } from "../../../components/secrets/credentials-page/table-resources";
import {
  PHI_ADMIN_ADDON_REQUESTS_RESOURCE_KEY,
  PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_ADMIN_WELL_KNOWN_RESOURCE_KEY,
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
  {
    key: PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.addonRequests,
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Add-on requests",
    description: "The Add-ons this Site asked the operator for, and what became of each request.",
    resources: [{
      resourceKey: PHI_ADMIN_ADDON_REQUESTS_RESOURCE_KEY,
      title: "Add-on requests",
      rowIdentityPath: "id",
      fields: [
        { key: "id", title: "ID", type: "string", required: true },
        { key: "addonId", title: "Add-on id", type: "string" },
        { key: "name", title: "Name", type: "string" },
        { key: "note", title: "Note", type: "string" },
        { key: "answer", title: "Answer", type: "string" },
        {
          key: "status",
          title: "Status",
          type: "enum",
          options: ["open", "fulfilled", "declined", "withdrawn"].map((value) => ({ value, label: value })),
        },
        { key: "open", title: "Open", type: "boolean" },
        { key: "requestedBy", title: "Requested by", type: "string" },
        { key: "createdAt", title: "Requested", type: "datetime" },
        { key: "closedAt", title: "Closed", type: "datetime" },
      ],
      query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
      actions: [
        { key: "refresh", title: "Refresh", scope: "resource" },
        { key: "add", title: "Request an Add-on", scope: "resource" },
        { key: "withdraw", title: "Withdraw", scope: "row", intent: "destructive", confirmation: "required" },
      ],
    }],
  },
  {
    key: PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.wellKnown,
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Well-known files",
    description: "The files the Site answers under /.well-known/.",
    resources: [{
      resourceKey: PHI_ADMIN_WELL_KNOWN_RESOURCE_KEY,
      title: "Well-known files",
      rowIdentityPath: "name",
      fields: [
        { key: "name", title: "File", type: "string", required: true },
        { key: "contentType", title: "Type", type: "string" },
        { key: "bytes", title: "Bytes", type: "number" },
        { key: "updatedAt", title: "Changed", type: "datetime" },
      ],
      query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
      actions: [
        { key: "refresh", title: "Refresh", scope: "resource" },
        { key: "upload", title: "Upload file", scope: "resource" },
        { key: "replace", title: "Replace", scope: "row" },
        { key: "remove", title: "Remove", scope: "row", intent: "destructive", confirmation: "required" },
      ],
    }],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
