import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";
import { PHI_AUTH_MEMBER_TOKEN_SCOPES } from "./member-tokens/scopes";

/** The method keys Core records on a session (`authMethodKeys`): the primary methods and the second factors. */
const PHI_AUTH_SESSION_METHOD_KEYS = [
  "password",
  "passkey",
  "google",
  "apple",
  "github",
  "microsoft",
  "totp",
  "recovery-code",
  "email-otp",
] as const;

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
          { key: "sortOrder", title: "Sort order", type: "number" },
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
          // "Firefox on macOS" in the reader's words (`deviceTemplate`), the raw User-Agent where Core named neither.
          { key: "device", title: "Device", type: "string" },
          {
            key: "authMethods",
            title: "Sign-in method",
            type: "enum[]",
            // Core's method keys a session records; the Page names them in the reader's language.
            options: PHI_AUTH_SESSION_METHOD_KEYS.map((value) => ({ value, label: value })),
          },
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
          {
            key: "revokeOthers",
            title: "Sign out all other sessions",
            scope: "resource",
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
          {
            key: "unlink",
            title: "Unlink",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
          },
        ],
      },
    ],
  },
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.passkeys,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Own passkeys",
    description: "The signed-in account's passkeys on this Site (GET /api/auth/account/passkeys); each can be renamed and removed.",
    resources: [
      {
        resourceKey: "passkeys",
        title: "Passkeys",
        rowIdentityPath: "id",
        // The rename dialog's Form reads its row here.
        recordRead: true,
        fields: [
          { key: "id", title: "Passkey", type: "string", required: true },
          { key: "label", title: "Name", type: "string" },
          // `synced` where the authenticator backs it up (Core's flag 2), `device` where it stays on one.
          { key: "storage", title: "Stored", type: "string" },
          // `other-domain` for a passkey of a host the Site no longer answers on (flag 4): it cannot sign in.
          { key: "usability", title: "Usable", type: "string" },
          { key: "createdAt", title: "Added", type: "datetime" },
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
          {
            key: "delete",
            title: "Remove",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
          },
        ],
      },
    ],
  },
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.recoveryCodes,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Own recovery codes",
    description: "The signed-in account's set of recovery codes on this Site by position, which are used and when (GET /api/auth/account/security); never the codes. Listed only while the account has a second factor.",
    resources: [
      {
        resourceKey: "recoveryCodes",
        title: "Recovery codes",
        rowIdentityPath: "position",
        summaryFields: [
          { key: "remaining", title: "Left", type: "number" },
          { key: "total", title: "In the set", type: "number" },
          // Three or fewer left: time for a new set.
          { key: "fewLeft", title: "Few left", type: "boolean" },
        ],
        fields: [
          { key: "position", title: "Position", type: "number", required: true },
          // "Code 3" in the reader's words (`codeTemplate`).
          { key: "code", title: "Code", type: "string" },
          { key: "usedAt", title: "Used", type: "datetime" },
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
  {
    key: PHI_AUTH_RUNTIME_DATA_PROVIDER_KEYS.memberTokens,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Own access tokens",
    description: "The signed-in member's access tokens on this Site (GET /api/auth/account/tokens); each can be revoked.",
    resources: [
      {
        resourceKey: "member-tokens",
        title: "Access tokens",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "Token", type: "string", required: true },
          { key: "label", title: "Name", type: "string" },
          {
            key: "scopes",
            title: "May",
            type: "enum[]",
            options: PHI_AUTH_MEMBER_TOKEN_SCOPES.map((scope) => ({ value: scope.key, label: scope.key })),
          },
          { key: "createdAt", title: "Made", type: "datetime" },
          { key: "expiresAt", title: "Ends", type: "datetime" },
          { key: "lastUsedAt", title: "Last used", type: "datetime" },
          { key: "lastUsedAddress", title: "Last used from", type: "string" },
          // `operator` where the server's operator made it, without the account's second factor.
          { key: "operatorIssued", title: "Made by operator", type: "string" },
        ],
        query: {
          search: false,
          filterFields: [],
          sorting: "none",
          pagination: "none",
        },
        actions: [
          { key: "refresh", title: "Refresh", scope: "resource" },
          { key: "add", title: "New token", scope: "resource" },
          {
            key: "revoke",
            title: "Revoke",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
          },
        ],
      },
    ],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
