import { PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER } from "../../../../constants/core-data-provider-keys";
import { PhiGroupMembershipFlags, PhiSiteGroupKind } from "../../../../constants/site-groups";
import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  type PhiControllerSignalAddress,
  type PhiSignalAddress,
  type PhiSignalRouteSet,
} from "../../../../types/signals";
import type {
  PhiTableActionDefinition,
  PhiTableColumnDefinition,
  PhiTableFooterConfig,
  PhiTableToolsConfig,
  PhiTableWidgetFeatures,
  PhiTableWidgetPresentation,
} from "../../../../types/table-widget";
import type { PhiProviderResourceSource } from "../../../../types/runtime-data-provider";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { PHI_GROUPS_COMPANY_ICON } from "../icons";
import type { getPhiGroupFormLabels } from "../labels";
import type { PhiSiteMediaStorageSettings } from "../../../../gateway/site-media-storage-reader";
import { PHI_STORAGE_SIZE_UNIT_LABEL } from "../../../../components/forms/storage-size";

/*
 * What the two Groups Pages have in common, written once.
 *
 * Administration lists every group of the Site and the App lists the reader's own, so the Pages are two
 * and stay two -- but both show a group's members from the same resource, both offer the same switches
 * on a group and both count their rows. Those parts lived in each Page Tree and drifted: the App's
 * tables had no footer because only the other copy was given one.
 */

type PhiGroupLabels = Awaited<ReturnType<typeof getPhiGroupFormLabels>>;

type PhiGroupRowCondition =
  | { valuePath: string; operator: "truthy" | "falsy" }
  | { valuePath: string; operator: "equals"; value: string };

/** A membership level as the word the reader knows it by, for a badge and for the level editor. */
export function buildPhiGroupLevelValueMap(labels: PhiGroupLabels): Record<string, string> {
  return {
    [String(PhiGroupMembershipFlags.Member)]: labels.levels.member,
    [String(PhiGroupMembershipFlags.Author)]: labels.levels.author,
    [String(PhiGroupMembershipFlags.Editor)]: labels.levels.editor,
    [String(PhiGroupMembershipFlags.Manager)]: labels.levels.manager,
  };
}

/** The switches someone who manages a group sets on it, each with its hint behind the heading. */
export function buildPhiGroupSettingColumns(labels: PhiGroupLabels): PhiTableColumnDefinition[] {
  const setting = (key: string, title: string, description: string): PhiTableColumnDefinition => ({
    key,
    fieldKey: key,
    title,
    description,
    renderer: "switch",
    editor: { control: "switch" },
    sizing: { mode: "content" },
  });
  return [
    {
      ...setting("showMemberCompany", labels.columns.showCompany, labels.columns.showCompanyHint),
      // The heading is the icon alone; `title` stays its accessible name and tooltip.
      titleIcon: PHI_GROUPS_COMPANY_ICON,
      titleDisplay: "icon",
      // Core keeps it on for a Team and a Company; only a Project's switch can be moved.
      editor: {
        control: "switch",
        disabledWhen: {
          source: "row",
          valuePath: "kind",
          operator: "notEquals",
          value: String(PhiSiteGroupKind.Project),
        },
      },
    },
    // Conversations between the members: a speech bubble.
    { ...setting("threads", labels.columns.threads, labels.columns.threadsHint), titleIcon: "message", titleDisplay: "icon" },
    // Conversations across groups: the share glyph, a line leaving one group for another.
    {
      ...setting("crossGroupThreads", labels.columns.crossGroupThreads, labels.columns.crossGroupThreadsHint),
      titleIcon: "share-alt",
      titleDisplay: "icon",
    },
  ];
}

/**
 * A group's Space as administration reads and sets it: what it uses, its own quota, and the Storage
 * Profile it writes new files to.
 *
 * The quota is a cell for every group, an Add-on's too -- Core decides who may and makes the Space where
 * there is none yet. The Profiles are this Site's, so the choices are set here (`editor.options`), as the
 * Media settings' Spaces table sets them: the offered ones that take new files, by key, which is the name
 * the operator gave a Profile. With one such Profile or none there is nothing to choose and the cell is
 * text. Where the Site has no Group Spaces, Core takes no write and the columns only read.
 */
export function buildPhiGroupSpaceColumns(
  labels: PhiGroupLabels,
  media: { groupSpacesEnabled: boolean; storage: PhiSiteMediaStorageSettings },
): PhiTableColumnDefinition[] {
  const { storage } = media;
  const offered = storage.allowedProfileIds.length > 0
    ? storage.profiles.filter((profile) => storage.allowedProfileIds.includes(profile.id))
    : storage.profiles;
  const choices = offered
    .filter((profile) => !profile.disabled)
    .map((profile) => ({ value: profile.key, label: profile.key }));
  return [
    {
      key: "spaceUsedMegabytes",
      fieldKey: "spaceUsedMegabytes",
      title: labels.columns.spaceUsed,
      align: "right",
      sizing: { mode: "content" },
    },
    {
      key: "spaceQuotaMegabytes",
      fieldKey: "spaceQuotaMegabytes",
      title: labels.columns.spaceQuota,
      description: labels.columns.spaceQuotaHint,
      emptyText: labels.columns.spaceDefault,
      align: "right",
      sizing: { mode: "content" },
      ...(media.groupSpacesEnabled ? { editor: { prefix: PHI_STORAGE_SIZE_UNIT_LABEL } } : {}),
    },
    ...(media.groupSpacesEnabled
      ? [{
          key: "spaceStorageProfile",
          fieldKey: "spaceStorageProfile",
          title: labels.columns.storage,
          description: labels.columns.storageHint,
          // No Space yet: the Site's default for new Group Spaces decides when one is made.
          emptyText: labels.columns.spaceDefault,
          sizing: { mode: "content" },
          ...(choices.length > 1 ? { editor: { control: "select", options: choices } } : {}),
        } satisfies PhiTableColumnDefinition]
      : []),
  ];
}

/** How many groups the list holds, under it. */
export function buildPhiGroupsFooter(labels: PhiGroupLabels): PhiTableFooterConfig {
  return {
    template: labels.groups.footer,
    values: [{ key: "groups", value: { source: "core", fieldKey: "totalRows" } }],
    align: "start",
  };
}

/**
 * Changing a group's name, from its row: a dialog the Page places (`openActionKey` `edit`) opens on the
 * signal, and the Groups Controller carries the write. `blockedWhen` names what makes a row one this reader
 * cannot rename -- Core's own rule (`siteGroupAbilities.rename`), as far as the row says it.
 */
export function buildPhiGroupEditAction(
  labels: PhiGroupLabels,
  blockedWhen: readonly PhiGroupRowCondition[],
): PhiTableActionDefinition {
  return {
    key: "edit",
    label: labels.actions.edit,
    icon: "edit",
    display: "icon",
    execution: "signal",
    disabledWhen: {
      match: "any",
      conditions: blockedWhen.map((condition) => ({
        source: "row" as const,
        ...condition,
        reason: labels.actions.edit,
      })),
    },
  };
}

/**
 * Ending a group, from its row. `blockedWhen` names what makes a row one this reader cannot end -- the
 * two Pages differ in that and in nothing else about the action.
 */
export function buildPhiGroupRetireAction(
  labels: PhiGroupLabels,
  blockedWhen: readonly PhiGroupRowCondition[],
): PhiTableActionDefinition {
  return {
    key: "retire",
    label: labels.actions.retire,
    icon: "antd:stop",
    display: "icon",
    mode: "danger",
    execution: "provider",
    disabledWhen: {
      match: "any",
      conditions: blockedWhen.map((condition) => ({
        source: "row" as const,
        ...condition,
        reason: labels.actions.retire,
      })),
    },
    confirm: {
      title: labels.actions.retireConfirmTitle,
      description: labels.actions.retireConfirmText,
      okText: labels.actions.retireConfirmOk,
      cancelText: labels.actions.removeConfirmCancel,
    },
  };
}

/**
 * The members of the selected group: source, presentation and features of the Table. The Page adds
 * its own signal routes, because whom the Table speaks to is the Page's arrangement.
 *
 * `audience` is the one real difference. `colleagues` is what a member sees of the others -- a name, a
 * level, the company where the group shows it; no address and no source, because a colleague is
 * recognized by name and where a membership comes from is an administration question. Core lists them
 * the direct members only: a member group grants reach, not acquaintance (owner, 2026-12-13).
 * `administration` adds address, source and date. Both show the member group a row comes through
 * (`viaName`): a group's Manager reads the App table and gets every row from Core, the derived ones
 * included, while a colleague gets only direct rows, whose column stays empty (owner, 2026-12-13).
 *
 * On both a row is removed where the control plane says this reader administers the group and the row is
 * written here (`manageable` = `manages` and Core's `editable`). It used to be the source being Core on
 * administration (`local`), which offered a Remove on an Add-on's group that Core then refused, and hid
 * it on an Add-on group the Site administers; a row that comes through a member group, or that a
 * Directory or an Add-on contributes, is read here and changed at its source.
 *
 * The level is edited in the cell it is read in on both: the provider states per row, through the
 * field's `mutableWhen`, whether this reader may -- a member sees the same table without an editor.
 */
export function buildPhiGroupMembersTable({
  labels,
  audience,
  tools,
  toolbar,
}: {
  labels: PhiGroupLabels;
  audience: "colleagues" | "administration";
  tools?: PhiTableToolsConfig;
  toolbar?: PhiTableActionDefinition[];
}): {
  source: PhiProviderResourceSource;
  presentation: PhiTableWidgetPresentation;
  features: PhiTableWidgetFeatures;
} {
  const administration = audience === "administration";
  const columns: PhiTableColumnDefinition[] = [
    { key: "displayName", fieldKey: "displayName", title: labels.columns.name, sizing: { mode: "fill", minWidth: 200 } },
    administration
      ? { key: "email", fieldKey: "email", title: labels.columns.email, sizing: { mode: "content" } }
      : { key: "companyName", fieldKey: "companyName", title: labels.columns.company, sizing: { mode: "content" } },
    {
      key: "membershipFlags",
      fieldKey: "membershipFlags",
      title: labels.columns.level,
      renderer: "badge",
      valueMap: buildPhiGroupLevelValueMap(labels),
      editor: { control: "select" },
      sizing: { mode: "content" },
    },
    /*
     * One person may stand here more than once: directly, and through each member group. On both
     * audiences, because a Manager reads the App table as administration does (owner, 2026-12-13); a
     * colleague gets the direct rows only from Core, so the column stays empty for them.
     */
    { key: "viaName", fieldKey: "viaName", title: labels.columns.through, description: labels.columns.throughHint, sizing: { mode: "content" } },
    ...(administration ? [
      { key: "sourceProviderId", fieldKey: "sourceProviderId", title: labels.columns.source, renderer: "badge", valueLabelsProvider: PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER, sizing: { mode: "content" } },
      { key: "createdAt", fieldKey: "createdAt", title: labels.columns.since, renderer: "datetime", sizing: { mode: "content" } },
    ] satisfies PhiTableColumnDefinition[] : []),
  ];
  return {
    source: {
      providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table,
      resourceKey: "groupMembers",
    },
    presentation: {
      title: labels.members.title,
      description: labels.members.description,
      layout: { mode: "auto", overflowX: "auto" },
      controlSize: "small",
      columns,
      emptyState: { title: labels.members.empty, description: "" },
      footer: {
        template: labels.members.footer,
        values: [{ key: "members", value: { source: "core", fieldKey: "totalRows" } }],
        align: "start",
      },
    },
    features: {
      pagination: { enabled: true, pageSize: 25, pageSizes: [25, 50, 100] },
      sorting: { mode: "none" },
      search: { enabled: false },
      ...(tools ? { tools } : {}),
      editing: { mode: "cell" },
      actions: {
        rowLayout: "compact",
        ...(toolbar ? { toolbar } : {}),
        row: [{
          key: "delete",
          label: labels.actions.remove,
          icon: "antd:delete",
          display: "icon",
          mode: "danger",
          execution: "provider",
          disabledWhen: { match: "any", conditions: [{
            source: "row",
            valuePath: "manageable",
            operator: "falsy",
            reason: labels.actions.remove,
          }] },
          confirm: {
            title: labels.actions.removeConfirmTitle,
            description: labels.actions.removeConfirmText,
            okText: labels.actions.removeConfirmOk,
            cancelText: labels.actions.removeConfirmCancel,
          },
        }],
      },
    },
  };
}

/** A group's kind as the word the reader knows it by; read only, it is fixed when the group is made. */
export function buildPhiGroupKindColumn(labels: PhiGroupLabels): PhiTableColumnDefinition {
  return {
    key: "kind",
    fieldKey: "kind",
    title: labels.kind.column,
    renderer: "badge",
    valueMap: {
      [String(PhiSiteGroupKind.Team)]: labels.kind.team,
      [String(PhiSiteGroupKind.Company)]: labels.kind.company,
      [String(PhiSiteGroupKind.Project)]: labels.kind.project,
    },
    tagColorMap: {
      [String(PhiSiteGroupKind.Team)]: "processing",
      [String(PhiSiteGroupKind.Company)]: "purple",
      [String(PhiSiteGroupKind.Project)]: "default",
    },
    sizing: { mode: "content" },
  };
}

/** A condition on the Groups Controller's state, for an action that stands only where Core would take it. */
function controllerCondition(
  controllerAddress: PhiControllerSignalAddress,
  valuePath: string,
  reason?: string,
  operator: "truthy" | "falsy" = "truthy",
) {
  return {
    source: "controller" as const,
    controllerAddress,
    valuePath,
    operator,
    ...(reason ? { reason } : {}),
  };
}

/**
 * The selected Team's invitations, with the `+` that invites into it -- there only where Core lets this
 * viewer invite (`selectedGroupCanInvite`, the Controller's reading of `group.can.invite`). An open
 * invitation can be withdrawn; every other state is history.
 */
export function buildPhiGroupInvitationsTable({
  labels,
  controllerAddress,
}: {
  labels: PhiGroupLabels;
  controllerAddress: PhiControllerSignalAddress;
}): {
  source: PhiProviderResourceSource;
  presentation: PhiTableWidgetPresentation;
  features: PhiTableWidgetFeatures;
} {
  return {
    source: { providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table, resourceKey: "invitations" },
    presentation: {
      title: labels.invitations.title,
      description: labels.invitations.description,
      layout: { mode: "auto", overflowX: "auto" },
      controlSize: "small",
      columns: [
        { key: "email", fieldKey: "email", title: labels.columns.email, sizing: { mode: "fill", minWidth: 200 } },
        { key: "level", fieldKey: "level", title: labels.columns.level, renderer: "badge", valueMap: buildPhiGroupLevelValueMap(labels), sizing: { mode: "content" } },
        {
          key: "state",
          fieldKey: "state",
          title: labels.invitations.state,
          renderer: "badge",
          valueMap: labels.invitations.states,
          tagColorMap: { sent: "processing", joined: "success", requested: "warning", approved: "success", declined: "error", revoked: "default", expired: "default" },
          sizing: { mode: "content" },
        },
        { key: "createdAt", fieldKey: "createdAt", title: labels.invitations.created, renderer: "datetime", sizing: { mode: "content" } },
        { key: "expiresAt", fieldKey: "expiresAt", title: labels.invitations.expires, renderer: "datetime", sizing: { mode: "content" } },
      ],
      emptyState: { title: labels.invitations.empty, description: "" },
      footer: {
        template: labels.invitations.footer,
        values: [{ key: "invitations", value: { source: "core", fieldKey: "totalRows" } }],
        align: "start",
      },
    },
    features: {
      pagination: { enabled: false, pageSize: 100 },
      sorting: { mode: "none" },
      search: { enabled: false },
      actions: {
        rowLayout: "compact",
        toolbar: [{
          key: "invite",
          label: labels.invite.title,
          icon: "antd:mail",
          display: "icon",
          mode: "primary",
          execution: "signal",
          visibleWhen: controllerCondition(controllerAddress, "selectedGroupCanInvite"),
        }],
        row: [{
          key: "revoke",
          label: labels.actions.revoke,
          icon: "antd:stop",
          display: "icon",
          mode: "danger",
          execution: "provider",
          disabledWhen: { match: "any", conditions: [{ source: "row", valuePath: "open", operator: "falsy", reason: labels.actions.revoke }] },
          confirm: {
            title: labels.actions.revokeConfirmTitle,
            description: labels.actions.revokeConfirmText,
            okText: labels.actions.revokeConfirmOk,
            cancelText: labels.actions.removeConfirmCancel,
          },
        }],
      },
    },
  };
}

/**
 * Whom the invitations Table speaks to: its `+` opens the invite dialog (`openActionKey: "invite"`), it
 * asks the Controller for the condition its `+` stands on, and it hears the selected Team, a reload after
 * an invitation went out, and the Controller's condition.
 */
export function buildPhiGroupInvitationsTableRoutes(
  prefix: string,
  tableAddress: PhiSignalAddress,
  inviteOverlayAddress: PhiSignalAddress,
  controllerAddress: PhiControllerSignalAddress,
): PhiSignalRouteSet {
  return buildPhiSelectedGroupTableRoutes(prefix, "invite", "invitations", tableAddress, inviteOverlayAddress, controllerAddress);
}

/**
 * A Table about the selected group with a `+` of its own: the `+` opens its dialog, the Table asks the
 * Controller for the condition the `+` stands on, and it hears the selected group, a reload after a
 * write, and the Controller's condition. `action` and `table` name the routes (`<prefix>-<action>-action`,
 * `<prefix>-<table>-filter`, ...).
 */
function buildPhiSelectedGroupTableRoutes(
  prefix: string,
  action: string,
  table: string,
  tableAddress: PhiSignalAddress,
  overlayAddress: PhiSignalAddress,
  controllerAddress: PhiControllerSignalAddress,
): PhiSignalRouteSet {
  return {
    emits: [{
      routeKey: `${prefix}-${action}-action`,
      capabilityId: "actionActivate",
      scope: "page",
      channel: "action",
      action: "activate",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
      receiver: overlayAddress,
    }, {
      routeKey: `${prefix}-${table}-condition-request`,
      capabilityId: "conditionStateRequest",
      scope: "page",
      channel: "condition",
      action: "reload",
      valueType: "none",
      receiver: controllerAddress,
    }],
    listens: [{
      routeKey: `${prefix}-${table}-filter`,
      capabilityId: "filtersChange",
      scope: "page",
      channel: "filters",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
      receiver: tableAddress,
    }, {
      routeKey: `${prefix}-${table}-reload`,
      capabilityId: "reload",
      scope: "page",
      channel: "reload",
      action: "activate",
      valueType: "none",
      receiver: tableAddress,
    }, {
      routeKey: `${prefix}-${table}-condition-state`,
      capabilityId: "conditionStateChange",
      scope: "page",
      channel: "condition",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
      receiver: tableAddress,
    }],
  };
}

/**
 * The groups that are members of the selected group (owner, 2026-12-13), on administration only: what
 * each one is, where it comes from, the level its members hold here through it, and whether it is in
 * service. The `+` adds one and stands only where Core would take it -- a group is selected, in service,
 * and Core's `can.nest` says this viewer may (`selectedGroupCanNest`, which is false without a
 * selection). A row is removed where Core wrote the edge and this viewer may nest into the group
 * (`editable`); an Add-on's edge is the Add-on's.
 */
export function buildPhiGroupMemberGroupsTable({
  labels,
  controllerAddress,
}: {
  labels: PhiGroupLabels;
  controllerAddress: PhiControllerSignalAddress;
}): {
  source: PhiProviderResourceSource;
  presentation: PhiTableWidgetPresentation;
  features: PhiTableWidgetFeatures;
} {
  return {
    source: { providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table, resourceKey: "memberGroups" },
    presentation: {
      title: labels.memberGroups.title,
      description: labels.memberGroups.description,
      layout: { mode: "auto", overflowX: "auto" },
      controlSize: "small",
      columns: [
        { key: "name", fieldKey: "name", title: labels.columns.name, sizing: { mode: "fill", minWidth: 200 } },
        buildPhiGroupKindColumn(labels),
        { key: "providerId", fieldKey: "providerId", title: labels.columns.source, renderer: "badge", valueLabelsProvider: PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER, sizing: { mode: "content" } },
        { key: "level", fieldKey: "level", title: labels.columns.level, renderer: "badge", valueMap: buildPhiGroupLevelValueMap(labels), sizing: { mode: "content" } },
        // A retired member group relays nothing; it stays listed so the edge can be seen and removed.
        { key: "state", fieldKey: "state", title: labels.columns.state, renderer: "badge", valueMap: { active: labels.states.active, retired: labels.states.retired }, sizing: { mode: "content" } },
      ],
      emptyState: { title: labels.memberGroups.empty, description: "" },
      footer: {
        template: labels.memberGroups.footer,
        values: [{ key: "memberGroups", value: { source: "core", fieldKey: "totalRows" } }],
        align: "start",
      },
    },
    features: {
      pagination: { enabled: false, pageSize: 100 },
      sorting: { mode: "none" },
      search: { enabled: false },
      tools: { mode: "self-contained", reset: false, reload: true },
      actions: {
        rowLayout: "compact",
        toolbar: [{
          key: "nest",
          label: labels.nesting.title,
          icon: "plus",
          display: "icon",
          mode: "primary",
          execution: "signal",
          disabledWhen: { match: "any", conditions: [
            controllerCondition(controllerAddress, "selectedGroupCanNest", labels.nesting.unavailable, "falsy"),
            controllerCondition(controllerAddress, "selectedGroupRetired", labels.membership.retired),
          ] },
        }],
        row: [{
          key: "delete",
          label: labels.actions.unnest,
          icon: "antd:delete",
          display: "icon",
          mode: "danger",
          execution: "provider",
          disabledWhen: { match: "any", conditions: [{ source: "row", valuePath: "editable", operator: "falsy", reason: labels.actions.unnest }] },
          confirm: {
            title: labels.actions.unnestConfirmTitle,
            description: labels.actions.unnestConfirmText,
            okText: labels.actions.unnestConfirmOk,
            cancelText: labels.actions.removeConfirmCancel,
          },
        }],
      },
    },
  };
}

/**
 * Whom the member-groups Table speaks to: as the invitations Table (`buildPhiSelectedGroupTableRoutes`),
 * plus the Controller hearing a removed edge (`mutationChange`), because the selected group's member
 * list changes with it and only the Controller reaches that Table.
 */
export function buildPhiGroupMemberGroupsTableRoutes(
  prefix: string,
  tableAddress: PhiSignalAddress,
  nestOverlayAddress: PhiSignalAddress,
  controllerAddress: PhiControllerSignalAddress,
): PhiSignalRouteSet {
  const routes = buildPhiSelectedGroupTableRoutes(prefix, "nest", "member-groups", tableAddress, nestOverlayAddress, controllerAddress);
  return {
    ...routes,
    emits: [...(routes.emits ?? []), {
      routeKey: `${prefix}-member-groups-mutation`,
      capabilityId: "mutationChange",
      scope: "page",
      channel: "mutation",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableMutation,
      receiver: controllerAddress,
    }],
  };
}
