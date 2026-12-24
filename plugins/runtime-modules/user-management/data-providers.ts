import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import {
  PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS,
  PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS,
  PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_USER_MANAGEMENT_USERS_ACCESS_RESOURCE_KEYS,
} from "./ids";
import { PHIS_USER_FIELDS } from "@phis/contracts/users";
import { PhiGroupMembershipFlags } from "../../../constants/site-groups";

/** A Team level by its cumulative flag value, as a join request names the level it was invited at. */
const PHI_TEAM_LEVEL_OPTIONS = [
  { value: String(PhiGroupMembershipFlags.Member), label: "Member" },
  { value: String(PhiGroupMembershipFlags.Author), label: "Author" },
  { value: String(PhiGroupMembershipFlags.Editor), label: "Editor" },
  { value: String(PhiGroupMembershipFlags.Manager), label: "Manager" },
];
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID } from "./ids";
import { createPhiUserManagementControllerAddress } from "../../../plugins/runtime-modules/user-management/controller/address";

export const PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "User Management tables",
    description: "User and session data exposed by the User Management module.",
    resources: [
      {
        resourceKey: "users",
        title: "Users",
        rowIdentityPath: "id",
        recordRead: true,
        summaryFields: [
          { key: "siteTotal", title: "Site users", type: "number" },
        ],
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          {
            key: "enabled",
            title: "Enabled",
            type: "boolean",
            mutable: true,
            mutableWhen: { match: "all", conditions: [
              { source: "controller", controllerAddress: createPhiUserManagementControllerAddress(), valuePath: "permissions.readOnly", operator: "falsy" },
              { source: "row", valuePath: "self", operator: "falsy" },
            ] },
          },
          { key: "name", title: "Name", type: "string" },
          // The Site's prefix and the account id (`PHI-0001234`); null where the Site has no prefix. Read-only.
          { key: "customerNumber", title: "Customer number", type: "string" },
          { key: "email", title: "Email", type: "string" },
          { key: "accountType", title: "Account type", type: "string" },
          { key: "roleTags", title: "Roles", type: "json" },
          // What the person holds with their Teams; `roleTags` is their own, which the edit Form saves.
          { key: "effectiveRoleTags", title: "Effective roles", type: "json" },
          // The account type, then the effective Core roles but Staff, which the type says (`accountType` first).
          { key: "accountTags", title: "Account", type: "json" },
          // Per ladder that counts here the effective level, `{ ladder, label, level }` (phis-server's users list).
          { key: "levels", title: "Levels", type: "json" },
          // The same as words, "Accounting: Manager", from the Table's `params.words` (`readPhiGrantWords`).
          { key: "levelTags", title: "Levels", type: "json" },
          { key: "userFlagTags", title: "User flags", type: "json" },
          { key: "siteFlagTags", title: "Site flags", type: "json" },
          { key: "lastLoginAt", title: "Last login", type: "datetime" },
          { key: "createdAt", title: "Created", type: "datetime" },
          { key: "self", title: "Current user", type: "boolean" },
        ],
        query: {
          search: true,
          // `ladder` and `minLevel`: who stands on an Add-on's ladder, their own grant or a Team's.
          filterFields: ["accountType", "enabled", "ladder", "minLevel"],
          sorting: "single",
          pagination: "offset",
          total: true,
        },
        actions: [
          {
            key: "delete", title: "Delete", scope: "row",
            // Not there for a Maintainer, who reads the list and changes nothing; one's own row stays greyed.
            visibleWhen: { match: "all", conditions: [
              { source: "controller", controllerAddress: createPhiUserManagementControllerAddress(), valuePath: "permissions.readOnly", operator: "falsy" },
            ] },
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "self", operator: "truthy" },
            ] },
            intent: "destructive",
            confirmation: "required",
          },
          {
            key: "resetSecondFactor", title: "Reset second factor", scope: "row",
            visibleWhen: { match: "all", conditions: [
              { source: "controller", controllerAddress: createPhiUserManagementControllerAddress(), valuePath: "permissions.readOnly", operator: "falsy" },
            ] },
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "self", operator: "truthy" },
            ] },
            intent: "destructive",
            confirmation: "required",
          },
          { key: "refresh", title: "Refresh", scope: "resource" },
          { key: "create", title: "Create", scope: "resource", valueType: "json" },
          { key: "update", title: "Update", scope: "row", valueType: "json" },
        ],
      },
      {
        resourceKey: "userSessions",
        title: "User sessions",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "createdAt", title: "Created", type: "datetime" },
          { key: "status", title: "Status", type: "string" },
          { key: "lastSeenAt", title: "Last seen", type: "datetime" },
          { key: "expiresAt", title: "Expires", type: "datetime" },
          { key: "ipAddress", title: "IP address", type: "string" },
          { key: "userAgent", title: "User agent", type: "string" },
        ],
        query: { filterFields: ["userId"], sorting: "none", pagination: "none" },
      },
      {
        // Every live token of the Site's members (`/api/site/admin/member-tokens`, Site Admin only).
        resourceKey: PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.memberTokens,
        title: "Member access tokens",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "name", title: "Person", type: "string" },
          { key: "email", title: "Email", type: "string" },
          { key: "label", title: "Label", type: "string" },
          {
            key: "scopes",
            title: "Scopes",
            type: "enum[]",
            options: ["read", "content", "structure", "publish", "members", "settings", "commands", "media"]
              .map((value) => ({ value, label: value })),
          },
          { key: "createdAt", title: "Created", type: "datetime" },
          { key: "expiresAt", title: "Expires", type: "datetime" },
          { key: "lastUsedAt", title: "Last used", type: "datetime" },
          { key: "operatorIssued", title: "Issued by operator", type: "boolean" },
        ],
        query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
        actions: [
          { key: "refresh", title: "Refresh", scope: "resource" },
          { key: "revoke", title: "Revoke", scope: "row", intent: "destructive", confirmation: "required" },
        ],
      },
      {
        // One member's linked sign-in providers (`/api/site/admin/users/identities`, Admin and Maintainer).
        resourceKey: PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.identities,
        title: "Linked sign-in providers",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "providerKey", title: "Provider", type: "string" },
          { key: "createdAt", title: "Linked", type: "datetime" },
          { key: "lastUsedAt", title: "Last used", type: "datetime" },
        ],
        query: { search: false, filterFields: ["userId"], sorting: "none", pagination: "none" },
        actions: [
          { key: "refresh", title: "Refresh", scope: "resource" },
          { key: "unlink", title: "Unlink", scope: "row", intent: "destructive", confirmation: "required" },
        ],
      },
    ],
  },
  /*
   * What this Site lets Add-ons read of people with nobody acting (`users:v1` background access) and the
   * access log (phis-server `/api/site/admin/users-access`, Site Admin only; Core refuses everybody else
   * whatever a Table offers). A grant is the Admin's decision per Add-on and Site, so the Table grants what
   * the manifest asks, or withdraws it; it never widens it. How long the log is kept is one value: the
   * retention Form (`PHI_USER_MANAGEMENT_FORM_IDS.usersAccessRetention`) reads it here as its one record
   * and saves it through its own handler.
   */
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.usersAccess,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Customer data access",
    description: "Which Add-ons read people in the background, how long the access log is kept, and the log.",
    resources: [
      {
        resourceKey: PHI_USER_MANAGEMENT_USERS_ACCESS_RESOURCE_KEYS.addons,
        title: "Add-ons reading people",
        rowIdentityPath: "addonId",
        fields: [
          { key: "addonId", title: "Add-on", type: "string", required: true },
          ...(["fields", "background", "granted", "effective", "awaiting"] as const).map((key) => ({
            key,
            title: key,
            type: "enum[]" as const,
            options: PHIS_USER_FIELDS.map((value) => ({ value, label: value })),
          })),
          { key: "grantedAt", title: "Granted", type: "datetime" },
          { key: "grantedByUserId", title: "Granted by", type: "number" },
          // What the two acts apply to: something asked and not granted, and a grant to withdraw.
          { key: "hasAwaiting", title: "Fields awaiting a grant", type: "boolean" },
          { key: "hasGrant", title: "Granted", type: "boolean" },
          // The addresses people shared with the Add-on (manifest `users.shared`), and whether any can be ended.
          { key: "shares", title: "Shared addresses", type: "number" },
          { key: "hasShares", title: "Shared addresses present", type: "boolean" },
        ],
        query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
        actions: [
          {
            key: "grant",
            title: "Grant what is asked",
            scope: "row",
            intent: "write",
            confirmation: "required",
            disabledWhen: { source: "row", valuePath: "hasAwaiting", operator: "falsy" },
          },
          {
            key: "revoke",
            title: "Withdraw",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
            disabledWhen: { source: "row", valuePath: "hasGrant", operator: "falsy" },
          },
          {
            key: "revokeShares",
            title: "End shared addresses",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
            disabledWhen: { source: "row", valuePath: "hasShares", operator: "falsy" },
          },
        ],
      },
      {
        // The Add-ons that ask for client details (manifest `requestContext`), as Core lists them for the Site.
        resourceKey: PHI_USER_MANAGEMENT_USERS_ACCESS_RESOURCE_KEYS.clientContext,
        title: "Add-on caller details",
        rowIdentityPath: "addonId",
        fields: [
          { key: "addonId", title: "Add-on key", type: "string", required: true },
          { key: "name", title: "Add-on", type: "string" },
          {
            key: "fields",
            title: "Fields",
            type: "enum[]",
            options: ["ip", "userAgent", "platform", "languages"].map((value) => ({ value, label: value })),
          },
        ],
        query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
      },
      {
        /*
         * The record the retention Form opens on, read in the browser with the viewer's session when the
         * Form mounts and again after it saved -- never while the Page is built, which also happens with
         * nobody asking (text collection, translation). No Table lists it: the Form writes it.
         */
        resourceKey: PHI_USER_MANAGEMENT_USERS_ACCESS_RESOURCE_KEYS.retention,
        title: "Access log retention",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "days", title: "Days kept", type: "number", required: true },
        ],
        query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
      },
      {
        resourceKey: PHI_USER_MANAGEMENT_USERS_ACCESS_RESOURCE_KEYS.log,
        title: "Access log",
        rowIdentityPath: "key",
        fields: [
          { key: "key", title: "Entry", type: "string", required: true },
          { key: "at", title: "At", type: "datetime" },
          { key: "addonId", title: "Add-on", type: "string" },
          { key: "actor", title: "Acting", type: "string" },
          {
            key: "road",
            title: "Road",
            type: "enum",
            options: ["staff", "self", "background", "checkout", "shared"].map((value) => ({ value, label: value })),
          },
          {
            key: "operation",
            title: "Operation",
            type: "enum",
            options: ["describe", "addresses", "createAddress", "fileOf", "customerFile"].map((value) => ({ value, label: value })),
          },
          { key: "subjects", title: "Subjects", type: "json" },
          { key: "addressIds", title: "Addresses", type: "json" },
          {
            key: "fields",
            title: "Fields",
            type: "enum[]",
            options: PHIS_USER_FIELDS.map((value) => ({ value, label: value })),
          },
        ],
        // Newest first and no count: Core pages the log and says nothing of how long it is.
        query: { search: false, filterFields: ["subject", "addonId"], sorting: "none", pagination: "offset", total: false },
      },
    ],
  },
  /*
   * Who holds what (0.12 role model, phis-server `/api/site/grants/*`). Core decides every grant and every
   * read; the rows say what this viewer may change, read off what Core answered (`editable`, `removable`),
   * so a surface offers no cell Core would refuse. The Page hands the words a row carries
   * (`params.words`, `readPhiGrantWords`): the Provider answers in the browser, where no Label Set is read.
   */
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grants,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Access",
    description: "Core roles, Add-on levels and duties of one person or of everybody on one Add-on, with where each comes from.",
    resources: [
      {
        resourceKey: PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.access,
        title: "Access of one person",
        rowIdentityPath: "key",
        fields: [
          { key: "key", title: "Row", type: "string", required: true },
          { key: "kind", title: "Kind", type: "string" },
          { key: "userId", title: "Person", type: "number" },
          { key: "ladder", title: "Role key", type: "string" },
          { key: "ladderLabel", title: "Role", type: "string" },
          { key: "subject", title: "What", type: "string" },
          { key: "description", title: "Description", type: "string" },
          {
            key: "personal",
            title: "Own grant",
            type: "string",
            mutable: true,
            // The values this viewer may set on this row: none where they may set nothing.
            rowOptionsPath: "personalOptions",
            mutableWhen: { source: "row", valuePath: "editable", operator: "truthy" },
          },
          { key: "personalOptions", title: "Own grant options", type: "json" },
          { key: "effective", title: "Effective", type: "string" },
          { key: "origins", title: "Origin", type: "string" },
          { key: "editable", title: "Editable", type: "boolean" },
          { key: "personalLevel", title: "Own level", type: "number" },
          { key: "personalDuties", title: "Own duties", type: "number" },
          // On a level row, a level that does not count as granted and why (Core's `inactiveReason`).
          { key: "levelState", title: "Level state", type: "string" },
          { key: "inactiveHint", title: "Inactive hint", type: "string" },
        ],
        query: { search: false, filterFields: ["userId", "ladder"], sorting: "none", pagination: "none" },
        actions: [{ key: "refresh", title: "Refresh", scope: "resource" }],
      },
      {
        resourceKey: PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS.holders,
        title: "Everybody on one Add-on",
        rowIdentityPath: "userId",
        // A row is a person; the access Table beside it shows the one chosen.
        rowActivation: true,
        fields: [
          { key: "userId", title: "Person", type: "string", required: true },
          { key: "ladder", title: "Role key", type: "string" },
          { key: "displayName", title: "Name", type: "string" },
          { key: "level", title: "Level", type: "string" },
          { key: "duties", title: "Duties", type: "json" },
          { key: "origins", title: "Origin", type: "string" },
          { key: "personal", title: "Own grant", type: "boolean" },
          { key: "removable", title: "Removable", type: "boolean" },
          // A level that does not count as granted, and why: `staff` (not Staff) or `role` (without a Core
          // ladder's Area role), counting for nothing; `level` (no longer offered), counting as a lower level.
          { key: "inactive", title: "Inactive", type: "boolean" },
          { key: "inactiveReason", title: "Inactive reason", type: "string" },
          { key: "levelState", title: "Level state", type: "string" },
          { key: "inactiveHint", title: "Inactive hint", type: "string" },
        ],
        query: { search: false, filterFields: ["ladder"], sorting: "none", pagination: "none" },
        actions: [
          { key: "refresh", title: "Refresh", scope: "resource" },
          // The grant Form's values, handed on by the Controller: `{ ladder, userId, level, duties }`.
          { key: "grant", title: "Grant", scope: "resource", valueType: "json", intent: "write" },
          {
            key: "revoke",
            title: "Take back the own grant",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
            disabledWhen: { source: "row", valuePath: "removable", operator: "falsy" },
          },
        ],
      },
      /*
       * The Groups administration's Team access and join requests live here rather than in the Groups
       * Provider: they are grant administration, and only the Admin Area may carry them. User Management
       * is in the Admin Area by default; the Groups page places the two Tables over this Provider.
       */
      /*
       * What the selected Team carries for its members (`/api/site/grants/teams`): the Core roles every
       * member holds, and per Add-on ladder a highest level and duties each with the Team level that holds
       * it. A group of another kind carries nothing and lists no rows. Each row says whether this viewer
       * may change it (`editable`) and what it offers (`valueOptions`); Core decides every write.
       */
      {
        resourceKey: "teamAccess",
        title: "Team access",
        // A cell edit brings nothing but the row, so the identity names the Team as well.
        rowIdentityPath: "rowKey",
        fields: [
          { key: "rowKey", title: "Row", type: "string", required: true },
          { key: "kind", title: "Kind", type: "string" },
          { key: "ladder", title: "Role key", type: "string" },
          { key: "ladderLabel", title: "Role", type: "string" },
          { key: "subject", title: "Grants", type: "string" },
          { key: "description", title: "Description", type: "string" },
          { key: "editable", title: "Editable", type: "boolean" },
          { key: "valueOptions", title: "Choices", type: "json" },
          {
            key: "value",
            title: "Value",
            type: "string",
            rowOptionsPath: "valueOptions",
            mutable: true,
            mutableWhen: { match: "all", conditions: [
              { source: "row", valuePath: "editable", operator: "truthy" },
            ] },
          },
        ],
        query: { search: false, filterFields: ["groupId"], sorting: "none", pagination: "none" },
      },
      /*
       * Accepted invitations of accounts that are not staff yet (`/api/site/groups/requests`): the Site's
       * Maintainer or Admin approves -- the account becomes staff and joins -- or declines.
       */
      {
        resourceKey: "joinRequests",
        title: "Join requests",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "groupId", title: "Team ID", type: "string" },
          { key: "groupName", title: "Team", type: "string" },
          { key: "person", title: "Person", type: "string" },
          { key: "email", title: "Email", type: "string" },
          { key: "level", title: "Level", type: "enum", options: PHI_TEAM_LEVEL_OPTIONS },
          { key: "requestedAt", title: "Requested", type: "datetime" },
        ],
        query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
        actions: [
          { key: "approve", title: "Approve", scope: "row", intent: "write", confirmation: "required" },
          { key: "decline", title: "Decline", scope: "row", intent: "destructive", confirmation: "required" },
        ],
      },
    ],
  },
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderOptions,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Add-on ladders",
    description: "The Add-ons whose levels count on the Site; with `grantable`, those the viewer may grant on.",
  },
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderLevelOptions,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Grantable levels",
    description: "The field's own levels, kept to those the viewer may grant on the chosen Add-on.",
  },
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderDutyOptions,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Add-on duties",
    description: "The duties the chosen Add-on declares, each by its bit.",
  },
  {
    key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grantCandidates,
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Staff to grant to",
    description: "The Site's staff an Add-on's Manager may grant a level to, searched by name.",
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
