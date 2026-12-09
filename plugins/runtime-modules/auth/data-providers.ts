import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";

export const PHI_AUTH_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.installations,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Auth provider installations",
    description: "Identity provider installations of the current site (AUTHENTICATION.md section 8).",
    resources: [
      {
        resourceKey: "installations",
        title: "Provider installations",
        rowIdentityPath: "installationKey",
        recordRead: true,
        summaryFields: [
          { key: "loginEnabledCount", title: "Offered on login", type: "number" },
        ],
        fields: [
          { key: "installationKey", title: "Installation", type: "string", required: true },
          { key: "providerKey", title: "Provider", type: "string", required: true },
          { key: "clientId", title: "Client ID", type: "string" },
          { key: "tenant", title: "Tenant", type: "string" },
          { key: "teamId", title: "Team ID", type: "string" },
          { key: "keyId", title: "Key ID", type: "string" },
          { key: "enabled", title: "Installation enabled", type: "boolean", mutable: true },
          { key: "loginEnabled", title: "Offer on login", type: "boolean", mutable: true },
          { key: "sortOrder", title: "Order", type: "number" },
          { key: "secretStatus", title: "Secret", type: "string" },
          { key: "validationStatus", title: "Validation", type: "string" },
          { key: "callbackUri", title: "Callback URI", type: "string" },
          { key: "linkedIdentities", title: "Linked identities", type: "number" },
        ],
        query: {
          search: false,
          filterFields: [],
          sorting: "none",
          pagination: "none",
        },
        actions: [
          { key: "refresh", title: "Refresh", scope: "resource" },
          { key: "test", title: "Test", scope: "row" },
          {
            key: "delete",
            title: "Delete",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
          },
        ],
      },
    ],
  },
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.sessions,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Own sessions",
    description: "The signed-in account's live sessions on this Site (GET /api/auth/account/security); one it does not sit in can be ended.",
    resources: [
      {
        resourceKey: "sessions",
        title: "Sessions",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "Session", type: "string", required: true },
          { key: "userAgent", title: "Device", type: "string" },
          { key: "ipAddress", title: "IP address", type: "string" },
          { key: "createdAt", title: "Signed in", type: "datetime" },
          { key: "lastSeenAt", title: "Last active", type: "datetime" },
          { key: "current", title: "This device", type: "string" },
          { key: "revocable", title: "Can be ended", type: "boolean" },
        ],
        query: {
          search: false,
          filterFields: [],
          sorting: "none",
          pagination: "none",
        },
        actions: [
          { key: "refresh", title: "Refresh", scope: "resource" },
          {
            key: "revoke",
            title: "End session",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
          },
        ],
      },
    ],
  },
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.identities,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Own linked login providers",
    description: "The external sign-in identities linked to the signed-in account (GET /api/auth/account/security).",
    resources: [
      {
        resourceKey: "identities",
        title: "Linked login providers",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "Identity", type: "string", required: true },
          { key: "providerKey", title: "Provider", type: "string" },
          { key: "issuer", title: "Issuer", type: "string" },
          { key: "createdAt", title: "Linked", type: "datetime" },
          { key: "lastUsedAt", title: "Last used", type: "datetime" },
        ],
        query: {
          search: false,
          filterFields: [],
          sorting: "none",
          pagination: "none",
        },
        actions: [
          { key: "refresh", title: "Refresh", scope: "resource" },
        ],
      },
    ],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
