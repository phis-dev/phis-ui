import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import type { PhiTableProviderFieldDefinition } from "../../../types/table-widget";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import { PHI_GROUPS_RUNTIME_MODULE_ID } from "./ids";
import { PhiGroupMembershipFlags } from "../../../constants/site-groups";
import { PHI_SITE_GROUP_KIND_OPTIONS } from "@phis/contracts/site-groups";
import { PHI_GROUP_INVITATION_STATES } from "./services/group-requests";

/**
 * A group's kind as an enum holds it, the number as text. Read only: a group's kind is fixed when it is
 * made (phis-server refuses any way to change it), so no field below lets a cell write it.
 */
const PHI_GROUP_KIND_FIELD = {
  key: "kind",
  title: "Kind",
  type: "enum",
  options: PHI_SITE_GROUP_KIND_OPTIONS.map((option) => ({ value: String(option.value), label: option.label })),
} satisfies PhiTableProviderFieldDefinition as PhiTableProviderFieldDefinition;

/** The membership levels a person picks from, by their cumulative flag values. */
const PHI_GROUP_MEMBERSHIP_LEVEL_OPTIONS = [
  { value: String(PhiGroupMembershipFlags.Member), label: "Member" },
  { value: String(PhiGroupMembershipFlags.Author), label: "Author" },
  { value: String(PhiGroupMembershipFlags.Editor), label: "Editor" },
  { value: String(PhiGroupMembershipFlags.Manager), label: "Manager" },
];

/**
 * Groups and their members, as administration reads them.
 *
 * Two resources rather than one nested shape: a group row is what the Site administers, a membership
 * row is what a group's Manager administers, and the two carry different authority. The membership
 * level is the only mutable field -- everything else about a member belongs to their account.
 */
export const PHI_GROUPS_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.groupOptions,
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Site groups",
    description: "The Site's groups, for naming one in a form.",
  },
  {
    key: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.myGroupOptions,
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "My groups",
    description: "The groups the actor manages, for a form that writes inside one of them.",
  },
  {
    key: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.memberCandidates,
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Group member candidates",
    description: "The Site's users, for naming one when a membership is written.",
  },
  {
    key: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table,
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Groups",
    description: "Site groups, their members, and the Space each group shares.",
    resources: [
      {
        resourceKey: "groups",
        title: "Groups",
        rowIdentityPath: "id",
        // A row is a group; the page beside it shows the one that was chosen.
        rowActivation: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "name", title: "Name", type: "string" },
          { key: "key", title: "Key", type: "string" },
          PHI_GROUP_KIND_FIELD,
          { key: "memberCount", title: "Members", type: "number" },
          { key: "manages", title: "Manages", type: "boolean" },
          {
            key: "showMemberCompany",
            title: "Show company",
            type: "boolean",
            mutable: true,
            mutableWhen: { match: "all", conditions: [
              { source: "row", valuePath: "manages", operator: "truthy" },
            ] },
          },
          /*
           * What this group does with conversations.
           *
           * Whether the Site offers group threads at all is the Modules' declaration, not a cell here.
           * These two say which groups use what is offered -- so a Site can run the Modules and still
           * have most of its groups be what they always were. `crossGroupThreads` brings `threads`
           * with it and clearing `threads` takes it away; the rule lives in Core, and this surface
           * shows the result rather than reproducing it.
           */
          {
            key: "threads",
            title: "Group threads",
            type: "boolean",
            mutable: true,
            mutableWhen: { match: "all", conditions: [
              { source: "row", valuePath: "manages", operator: "truthy" },
            ] },
          },
          {
            key: "crossGroupThreads",
            title: "Threads with other groups",
            type: "boolean",
            mutable: true,
            mutableWhen: { match: "all", conditions: [
              { source: "row", valuePath: "manages", operator: "truthy" },
            ] },
          },
          { key: "providerId", title: "Source", type: "string" },
          // Whether the group is Core-owned. A group a Directory contributes has no state to write
          // here: it stops being asserted at its source.
          { key: "local", title: "Local", type: "boolean" },
          // Retirement is a command with consequences, not a value someone toggles in a cell, so it is
          // read here and written through an action that asks first.
          { key: "retired", title: "Retired", type: "boolean" },
          { key: "retiredAt", title: "Retired since", type: "datetime" },
          // The same state as a name, because a badge renders a name and not a flag. The page maps
          // these to the reader's language the way it maps the membership level.
          { key: "state", title: "State", type: "enum", options: [
            { value: "active", label: "In service" },
            { value: "retired", label: "Retired" },
          ] },
          { key: "spaceUsedBytes", title: "Space used", type: "number" },
          { key: "spaceQuotaBytes", title: "Space quota", type: "number" },
          /*
           * The group's Space as administration sizes and places it, through Core's Space route
           * (`PATCH /api/site/media/spaces/group:<id>`), which makes the Space where the group has none
           * yet. Megabytes, as every quota of the Media settings states them; empty hands the Space back to
           * the Site default. The Profile is its key; Core takes it from Maintainer and Admin only, and
           * only among the Profiles the Site offers -- the Page names them (`editor.options`).
           */
          { key: "spaceUsedMegabytes", title: "Space used", type: "number" },
          { key: "spaceQuotaMegabytes", title: "Space quota", type: "number", mutable: true, constraints: { min: 0 } },
          { key: "spaceStorageProfile", title: "Storage", type: "string", mutable: true },
        ],
        query: { search: false, sorting: "none", pagination: "offset", total: true },
        actions: [
          { key: "refresh", title: "Refresh", scope: "resource" },
          { key: "create", title: "Create", scope: "resource", valueType: "json" },
          {
            key: "retire", title: "Retire", scope: "row",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "manages", operator: "falsy" },
              { source: "row", valuePath: "local", operator: "falsy" },
              { source: "row", valuePath: "retired", operator: "truthy" },
            ] },
            intent: "destructive",
            confirmation: "required",
          },
          /*
           * Only here, never on the App's own list: a retired group grants nothing, so it cannot appear
           * among the groups someone is in. The way back therefore sits where retired groups are
           * visible at all -- which is the Site-wide scope, and that scope is Maintainer or Admin.
           */
          {
            key: "reactivate", title: "Reactivate", scope: "row",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "local", operator: "falsy" },
              { source: "row", valuePath: "retired", operator: "falsy" },
            ] },
            confirmation: "required",
          },
        ],
      },
      {
        resourceKey: "myGroups",
        title: "My groups",
        rowIdentityPath: "id",
        rowActivation: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "name", title: "Group", type: "string" },
          PHI_GROUP_KIND_FIELD,
          {
            key: "membershipFlags",
            title: "Level",
            type: "enum",
            options: PHI_GROUP_MEMBERSHIP_LEVEL_OPTIONS,
          },
          { key: "canContribute", title: "May contribute", type: "boolean" },
          { key: "manages", title: "Manages", type: "boolean" },
          {
            key: "showMemberCompany",
            title: "Show company",
            type: "boolean",
            mutable: true,
            // A display decision the group's own Manager owns, and only for a group they manage.
            mutableWhen: { match: "all", conditions: [
              { source: "row", valuePath: "manages", operator: "truthy" },
            ] },
          },
          // The same two flags the administration list carries, for the Manager of one group rather
          // than for somebody looking at all of them.
          {
            key: "threads",
            title: "Group threads",
            type: "boolean",
            mutable: true,
            mutableWhen: { match: "all", conditions: [
              { source: "row", valuePath: "manages", operator: "truthy" },
            ] },
          },
          {
            key: "crossGroupThreads",
            title: "Threads with other groups",
            type: "boolean",
            mutable: true,
            mutableWhen: { match: "all", conditions: [
              { source: "row", valuePath: "manages", operator: "truthy" },
            ] },
          },
          { key: "local", title: "Local", type: "boolean" },
          { key: "spaceUsedBytes", title: "Space used", type: "number" },
          { key: "spaceQuotaBytes", title: "Space quota", type: "number" },
        ],
        query: { search: false, sorting: "none", pagination: "offset", total: true },
        actions: [
          { key: "refresh", title: "Refresh", scope: "resource" },
          // A Project of one's own, for a Manager of a Team or a Project: Core makes them its Manager.
          { key: "create", title: "Create project", scope: "resource", valueType: "json" },
          // Leaving is the member's own act, open to every member -- a Manager too (phis-server, Welle 3).
          {
            key: "leave", title: "Leave", scope: "row",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "local", operator: "falsy" },
            ] },
            intent: "destructive",
            confirmation: "required",
          },
          // A Manager runs the team and may end it. Putting one back is not offered here, because a
          // retired group is not in this list any more -- the level that would have allowed it is gone.
          {
            key: "retire", title: "Retire", scope: "row",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "manages", operator: "falsy" },
              { source: "row", valuePath: "local", operator: "falsy" },
            ] },
            intent: "destructive",
            confirmation: "required",
          },
        ],
      },
      {
        resourceKey: "groupMembers",
        title: "Members",
        // A membership is a pair, and the identity has to say both halves: a field edit carries no
        // query and an action carries no row, so nothing else would name the group.
        rowIdentityPath: "membershipKey",
        fields: [
          { key: "membershipKey", title: "Membership", type: "string", required: true },
          { key: "userId", title: "ID", type: "string" },
          { key: "displayName", title: "Name", type: "string" },
          { key: "email", title: "Email", type: "string" },
          // Absent from the answer unless the group shows it; declared so the App column can bind it.
          { key: "companyName", title: "Company", type: "string" },
          { key: "manageable", title: "Manageable", type: "boolean" },
          {
            key: "membershipFlags",
            title: "Level",
            // Enum rather than number: the level is a name a person picks, and only the three
            // cumulative values exist. The control plane normalizes anything else away.
            type: "enum",
            options: PHI_GROUP_MEMBERSHIP_LEVEL_OPTIONS,
            mutable: true,
            /*
             * `manageable` is the control plane's answer, not a guess: it is true only where this actor
             * administers this group and the row is Core-owned. A row a Directory contributes is read
             * here and changed at its source.
             */
            mutableWhen: { match: "all", conditions: [
              { source: "row", valuePath: "manageable", operator: "truthy" },
            ] },
          },
          { key: "sourceProviderId", title: "Source", type: "string" },
          { key: "createdAt", title: "Since", type: "datetime" },
        ],
        query: { filterFields: ["groupId"], sorting: "none", pagination: "offset", total: true },
        actions: [
          {
            key: "delete", title: "Remove", scope: "row",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "manageable", operator: "falsy" },
            ] },
            intent: "destructive",
            confirmation: "required",
          },
        ],
      },
      /*
       * One group as the Controller reads it when it is selected (`GET /api/site/groups?groupId=`): its
       * kind and what this viewer may do there (`can`), so the invitation controls are offered only where
       * Core would take them. No Table lists it.
       */
      {
        resourceKey: "group",
        title: "Group",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          PHI_GROUP_KIND_FIELD,
          { key: "team", title: "Team", type: "boolean" },
          { key: "canInvite", title: "May invite", type: "boolean" },
        ],
        query: { search: false, filterFields: [], sorting: "none", pagination: "none" },
      },
      /*
       * Invitations into the selected Team (`/api/site/groups/invitations`), for the Admin and the Team's
       * Manager. Inviting answers the same whether the address has an account or not; withdrawing takes
       * only an open one.
       */
      {
        resourceKey: "invitations",
        title: "Invitations",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "email", title: "Email", type: "string" },
          { key: "level", title: "Level", type: "enum", options: PHI_GROUP_MEMBERSHIP_LEVEL_OPTIONS },
          {
            key: "state",
            title: "State",
            type: "enum",
            options: PHI_GROUP_INVITATION_STATES.map((value) => ({ value, label: value })),
          },
          { key: "open", title: "Open", type: "boolean" },
          { key: "createdAt", title: "Sent", type: "datetime" },
          { key: "expiresAt", title: "Expires", type: "datetime" },
        ],
        query: { search: false, filterFields: ["groupId"], sorting: "none", pagination: "none" },
        actions: [
          { key: "invite", title: "Invite", scope: "resource", valueType: "json" },
          {
            key: "revoke", title: "Withdraw", scope: "row",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "open", operator: "falsy" },
            ] },
            intent: "destructive",
            confirmation: "required",
          },
        ],
      },
    ],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
