import { PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER } from "../../../../constants/core-data-provider-keys";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PHI_GRANTS_DATA_PROVIDER_KEY, PHI_GRANTS_RESOURCE_KEYS } from "../../../../constants/grant-provider-keys";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import {
  createPhiGroupsControllerAddress,
  PHI_GROUPS_CONTROLLER_INSTANCE_KEY,
  PHI_GROUPS_CONTROLLER_TYPE,
} from "../controller/address";
import { PHI_GROUPS_PAGE_LAYOUT_IDS, PHI_GROUPS_PAGE_OVERLAY_IDS, PHI_GROUPS_PAGE_WIDGET_IDS } from "../addresses";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { getPhiGroupFormLabels } from "../labels";
import {
  buildPhiGroupInvitationsTable,
  buildPhiGroupInvitationsTableRoutes,
  buildPhiGroupKindColumn,
  buildPhiGroupLevelValueMap,
  buildPhiGroupMemberGroupsTable,
  buildPhiGroupMemberGroupsTableRoutes,
  buildPhiGroupMembersTable,
  buildPhiGroupEditAction,
  buildPhiGroupRetireAction,
  buildPhiGroupSettingColumns,
  buildPhiGroupSpaceColumns,
  buildPhiGroupsFooter,
} from "./group-tables";
import {
  PHI_GROUPS_CREATE_FORM_DESCRIPTOR,
  PHI_GROUPS_EDIT_FORM_DESCRIPTOR,
  PHI_GROUPS_FORM_IDS,
  PHI_GROUPS_INVITATION_FORM_DESCRIPTOR,
  PHI_GROUPS_MEMBERSHIP_FORM_DESCRIPTOR,
  PHI_GROUPS_NESTING_FORM_DESCRIPTOR,
} from "../forms";
import { buildPhiGroupFormDialog, type PhiGroupDialogSubmit } from "./group-dialogs";
import { buildPhiGroupTeamAccessTable } from "./group-administration-tables";
import type { PhiFormDescriptor } from "../../../../types";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { getResolvedSiteMediaSettings } from "../../../../gateway/site-media-settings";
import { readPhiServerApiCredentials } from "../../../../helpers/phis-server-credentials";

const SYNTHETIC_ADMIN_GROUPS_REGION_IDS = {
  regionContent: -451,
} as const;

/**
 * Site groups and their members.
 *
 * Two tables, because the two rows carry different authority: a group is Site administration, a
 * membership is what a group's own Manager administers. Selecting a group is what fills the second
 * one -- the Controller translates the selection into a filter. The tables under them are about the
 * selected group as well: its member groups, what a Team carries, and its invitations.
 *
 * Each table adds through the `+` in its toolbar, like every other Table: it opens a dialog holding the
 * Form, whose footer cancels or submits it directly. The Controller only hears the success, reloads the
 * lists and closes the dialog.
 */
export async function buildPhiDefaultAdminGroupsPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  // The Site's Storage Profiles name the choices of a group Space's storage cell.
  const [labels, media] = await Promise.all([
    getPhiGroupFormLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    getResolvedSiteMediaSettings({
      apiBaseUrl: readPhiServerApiCredentials().apiBaseUrl,
      internalToken: readPhiServerApiCredentials().internalToken,
      siteKey: runtime.site.key,
    }),
  ]);
  const controllerAddress = createPhiGroupsControllerAddress();
  const membersTableAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetMembersTable);
  const createFormAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetCreateForm);
  const groupsTableAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetGroupsTable);
  const membershipFormAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetMembershipForm);
  const createOverlayAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_OVERLAY_IDS.overlayCreate);
  const membershipOverlayAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_OVERLAY_IDS.overlayMembership);
  const inviteOverlayAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_OVERLAY_IDS.overlayInvite);
  const editOverlayAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_OVERLAY_IDS.overlayEdit);
  const editFormAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetEditForm);
  const inviteFormAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetInviteForm);
  const teamAccessTableAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetTeamAccessTable);
  const invitationsTableAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetInvitationsTable);
  const requestsTableAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetRequestsTable);
  const memberGroupsTableAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetMemberGroupsTable);
  const nestOverlayAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_OVERLAY_IDS.overlayNest);
  const nestFormAddress = createPhiSignalAddress("cms", PHI_GROUPS_PAGE_WIDGET_IDS.widgetNestForm);
  const stateOptions = { active: labels.states.active, retired: labels.states.retired };

  const scaffold = buildPhiBasePageContentScaffold({
    page,
    regionId: SYNTHETIC_ADMIN_GROUPS_REGION_IDS.regionContent,
  });

  const nodes = createPhiCmsPresetNodes(page);
  const dialog = (
    workflow: "create" | "membership" | "invite" | "edit" | "nest",
    ids: Parameters<typeof buildPhiGroupFormDialog>[0]["ids"],
    text: { title: string; submit: string },
    formId: Parameters<typeof buildPhiGroupFormDialog>[0]["formId"],
    descriptor: PhiFormDescriptor,
    openActionKey: string,
    overlayAddress: ReturnType<typeof createPhiSignalAddress>,
    formAddress: ReturnType<typeof createPhiSignalAddress>,
    sortOrder: number,
    submit: PhiGroupDialogSubmit,
  ) => buildPhiGroupFormDialog({
    nodes,
    labels,
    controllerAddress,
    workflow: `admin-groups-${workflow}`,
    ids,
    text,
    formId,
    descriptor,
    openActionKey,
    overlayAddress,
    formAddress,
    sortOrder,
    submit,
  });
  // Core reads the kind as a number: the create Form hands its values to the Controller (`createValues`).
  const createDialog = dialog(
    "create",
    {
      overlay: PHI_GROUPS_PAGE_OVERLAY_IDS.overlayCreate,
      body: PHI_GROUPS_PAGE_LAYOUT_IDS.layoutCreate,
      footer: PHI_GROUPS_PAGE_LAYOUT_IDS.layoutCreateFooter,
      form: PHI_GROUPS_PAGE_WIDGET_IDS.widgetCreateForm,
      commands: PHI_GROUPS_PAGE_WIDGET_IDS.widgetCreateCommands,
    },
    { title: labels.create.title, submit: labels.actions.create },
    PHI_GROUPS_FORM_IDS.create,
    PHI_GROUPS_CREATE_FORM_DESCRIPTOR,
    "create",
    createOverlayAddress,
    createFormAddress,
    0,
    { mode: "signal", channel: "createValues" },
  );
  const membershipDialog = dialog(
    "membership",
    {
      overlay: PHI_GROUPS_PAGE_OVERLAY_IDS.overlayMembership,
      body: PHI_GROUPS_PAGE_LAYOUT_IDS.layoutMembership,
      footer: PHI_GROUPS_PAGE_LAYOUT_IDS.layoutMembershipFooter,
      form: PHI_GROUPS_PAGE_WIDGET_IDS.widgetMembershipForm,
      commands: PHI_GROUPS_PAGE_WIDGET_IDS.widgetMembershipCommands,
    },
    { title: labels.membership.title, submit: labels.membership.submit },
    PHI_GROUPS_FORM_IDS.membership,
    PHI_GROUPS_MEMBERSHIP_FORM_DESCRIPTOR,
    "addMember",
    membershipOverlayAddress,
    membershipFormAddress,
    1,
    { mode: "handler", valuesRequest: true },
  );
  // Inviting into the selected Team: the Team is the selection, which the Controller adds (`inviteValues`).
  // Renaming the group of the row the action was on; the Controller keeps it (`editValues`).
  const editDialog = dialog(
    "edit",
    {
      overlay: PHI_GROUPS_PAGE_OVERLAY_IDS.overlayEdit,
      body: PHI_GROUPS_PAGE_LAYOUT_IDS.layoutEdit,
      footer: PHI_GROUPS_PAGE_LAYOUT_IDS.layoutEditFooter,
      form: PHI_GROUPS_PAGE_WIDGET_IDS.widgetEditForm,
      commands: PHI_GROUPS_PAGE_WIDGET_IDS.widgetEditCommands,
    },
    { title: labels.edit.title, submit: labels.edit.submit },
    PHI_GROUPS_FORM_IDS.edit,
    PHI_GROUPS_EDIT_FORM_DESCRIPTOR,
    "edit",
    editOverlayAddress,
    editFormAddress,
    3,
    { mode: "signal", channel: "editValues", valuesRequest: { channel: "editValuesRequest" } },
  );
  const inviteDialog = dialog(
    "invite",
    {
      overlay: PHI_GROUPS_PAGE_OVERLAY_IDS.overlayInvite,
      body: PHI_GROUPS_PAGE_LAYOUT_IDS.layoutInvite,
      footer: PHI_GROUPS_PAGE_LAYOUT_IDS.layoutInviteFooter,
      form: PHI_GROUPS_PAGE_WIDGET_IDS.widgetInviteForm,
      commands: PHI_GROUPS_PAGE_WIDGET_IDS.widgetInviteCommands,
    },
    { title: labels.invite.title, submit: labels.invite.submit },
    PHI_GROUPS_FORM_IDS.invitation,
    PHI_GROUPS_INVITATION_FORM_DESCRIPTOR,
    "invite",
    inviteOverlayAddress,
    inviteFormAddress,
    2,
    { mode: "signal", channel: "inviteValues" },
  );
  // Adding a member group to the selected group: the Controller adds the selection (`nestValues`).
  const nestDialog = dialog(
    "nest",
    {
      overlay: PHI_GROUPS_PAGE_OVERLAY_IDS.overlayNest,
      body: PHI_GROUPS_PAGE_LAYOUT_IDS.layoutNest,
      footer: PHI_GROUPS_PAGE_LAYOUT_IDS.layoutNestFooter,
      form: PHI_GROUPS_PAGE_WIDGET_IDS.widgetNestForm,
      commands: PHI_GROUPS_PAGE_WIDGET_IDS.widgetNestCommands,
    },
    { title: labels.nesting.title, submit: labels.nesting.submit },
    PHI_GROUPS_FORM_IDS.nesting,
    PHI_GROUPS_NESTING_FORM_DESCRIPTOR,
    "nest",
    nestOverlayAddress,
    nestFormAddress,
    4,
    { mode: "signal", channel: "nestValues" },
  );
  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta: {
      title: { msgId: 0, source: "Groups", value: labels.page.title },
      description: {
        msgId: 0,
        source: "Site groups, their members, and the Space each group shares.",
        value: labels.page.description,
      },
    },
    /*
     * Who the Controller speaks to on this Page.
     *
     * It used to carry the Widget ids of both Groups Pages and send to all of them, relying on a
     * signal to an unlistened address going nowhere. Each Page names its own receivers now, so the
     * Controller no longer knows that the other Page exists.
     */
    controllerSettings: [{
      type: PHI_GROUPS_CONTROLLER_TYPE,
      instanceKey: PHI_GROUPS_CONTROLLER_INSTANCE_KEY,
      mountScope: "page",
      config: {
        createResourceKey: "groups",
        messages: {
          created: labels.messages.created,
          renamed: labels.messages.renamed,
          invitationSent: labels.messages.invitationSent,
          nested: labels.messages.nested,
          errors: labels.grantWords.errors,
        },
        signalRoutes: {
          emits: [
            /*
             * The selected group goes to every list about one group: its members, what the Team carries,
             * and its invitations. One output, one route per receiver.
             */
            ...([
              ["team-access", teamAccessTableAddress],
              ["invitations", invitationsTableAddress],
              ["member-groups", memberGroupsTableAddress],
            ] as const).map(([name, receiver]) => ({
              routeKey: `admin-groups-controller-${name}-filters`,
              capabilityId: "filtersChange",
              scope: "page" as const,
              channel: "filters",
              action: "change" as const,
              valueType: "json" as const,
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver,
            })),
            ...([
              ["invitations", invitationsTableAddress],
              ["requests", requestsTableAddress],
              ["member-groups", memberGroupsTableAddress],
            ] as const).map(([name, receiver]) => ({
              routeKey: `admin-groups-controller-reload-${name}`,
              capabilityId: "reload",
              scope: "page" as const,
              channel: "reload",
              action: "activate" as const,
              valueType: "none" as const,
              receiver,
            })),
            {
              // Whether the selected group takes invitations from this viewer: the `+` stands on it.
              routeKey: "admin-groups-controller-invitations-condition",
              capabilityId: "conditionStateChange",
              scope: "page",
              channel: "condition",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
              receiver: invitationsTableAddress,
            },
            {
              // Whether the selected group takes member groups from this viewer: that `+` stands on it.
              routeKey: "admin-groups-controller-member-groups-condition",
              capabilityId: "conditionStateChange",
              scope: "page",
              channel: "condition",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
              receiver: memberGroupsTableAddress,
            },
            {
              routeKey: "admin-groups-controller-filters",
              capabilityId: "filtersChange",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: membersTableAddress,
            },
            {
              routeKey: "admin-groups-controller-reload-groups",
              capabilityId: "reload",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: groupsTableAddress,
            },
            {
              routeKey: "admin-groups-controller-reload-members",
              capabilityId: "reload",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: membersTableAddress,
            },
            {
              routeKey: "admin-groups-controller-members-condition",
              capabilityId: "conditionStateChange",
              scope: "page",
              channel: "condition",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
              receiver: membersTableAddress,
            },
            {
              routeKey: "admin-groups-controller-membership-values",
              capabilityId: "membershipValues",
              scope: "page",
              channel: "values",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
              receiver: membershipFormAddress,
            },
            {
              routeKey: "admin-groups-controller-edit-values",
              capabilityId: "editValues",
              scope: "page",
              channel: "values",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
              receiver: editFormAddress,
            },
            ...([
              ["create", createOverlayAddress],
              ["membership", membershipOverlayAddress],
              ["invite", inviteOverlayAddress],
              ["edit", editOverlayAddress],
              ["nest", nestOverlayAddress],
            ] as const).map(([workflow, receiver]) => ({
              routeKey: `admin-groups-controller-${workflow}-dialog-close`,
              capabilityId: "dialogClose",
              scope: "page" as const,
              channel: "dialog",
              action: "close" as const,
              valueType: "none" as const,
              receiver,
            })),
          ],
        },
      },
    }],
    overlays: [createDialog.overlay, membershipDialog.overlay, inviteDialog.overlay, editDialog.overlay, nestDialog.overlay],
    regions: [scaffold.region],
    layoutNodes: [
      scaffold.layoutNode,
      ...createDialog.layouts,
      ...membershipDialog.layouts,
      ...inviteDialog.layouts,
      ...editDialog.layouts,
      ...nestDialog.layouts,
    ],
    contentWidgets: [
      nodes.widget({
        id: PHI_GROUPS_PAGE_WIDGET_IDS.widgetGroupsTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.groups.title,
        config: {
          source: {
            providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: "groups",
          },
          presentation: {
            title: labels.groups.title,
            layout: { mode: "auto", overflowX: "auto" },
            controlSize: "small",
            columns: [
              { key: "name", fieldKey: "name", title: labels.columns.name, sizing: { mode: "fill", minWidth: 200 } },
              { key: "key", fieldKey: "key", title: labels.columns.key, renderer: "code", sizing: { mode: "content" } },
              buildPhiGroupKindColumn(labels),
              { key: "memberCount", fieldKey: "memberCount", title: labels.columns.members, align: "right", sizing: { mode: "content" } },
              ...buildPhiGroupSpaceColumns(labels, media),
              // Administration always manages every group, so the switch is always here.
              ...buildPhiGroupSettingColumns(labels),
              { key: "providerId", fieldKey: "providerId", title: labels.columns.source, renderer: "badge", valueLabelsProvider: PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER, sizing: { mode: "content" } },
              // A retired group is listed here and nowhere else, so this is where its state is read.
              {
                key: "state",
                fieldKey: "state",
                title: labels.columns.state,
                renderer: "badge",
                valueMap: stateOptions,
                sizing: { mode: "content" },
              },
            ],
            footer: buildPhiGroupsFooter(labels),
          },
          features: {
            // One group at a time: the membership table below shows exactly what is selected here.
            // `retired` goes with the selection: the membership table's `+` is off for a retired group.
            rowSelection: { mode: "single", preserveSelectedRowIdentities: true, emitFields: ["retired"] },
            pagination: { enabled: true, pageSize: 25, pageSizes: [25, 50, 100] },
            sorting: { mode: "none" },
            search: { enabled: false },
            tools: { mode: "self-contained", reset: false, reload: true },
            editing: { mode: "cell" },
            actions: {
              rowLayout: "compact",
              toolbar: [{
                key: "create",
                label: labels.actions.create,
                icon: "plus",
                display: "icon",
                mode: "primary",
                execution: "signal",
              }],
              row: [
                // Administration is Site-wide, which is what Core asks to rename any group it owns.
                buildPhiGroupEditAction(labels, [{ valuePath: "local", operator: "falsy" }]),
                buildPhiGroupRetireAction(labels, [
                  { valuePath: "local", operator: "falsy" },
                  { valuePath: "retired", operator: "truthy" },
                ]),
                {
                  key: "reactivate",
                  label: labels.actions.reactivate,
                  icon: "antd:undo",
                  display: "icon",
                  execution: "provider",
                  disabledWhen: { match: "any", conditions: [
                    { source: "row", valuePath: "local", operator: "falsy", reason: labels.actions.reactivate },
                    { source: "row", valuePath: "retired", operator: "falsy", reason: labels.actions.reactivate },
                  ] },
                  confirm: {
                    title: labels.actions.reactivateConfirmTitle,
                    description: labels.actions.reactivateConfirmText,
                    okText: labels.actions.reactivateConfirmOk,
                    cancelText: labels.actions.removeConfirmCancel,
                  },
                },
              ],
            },
          },
          signalRoutes: {
            emits: [{
              // The `+`: the create dialog opens on it (`openActionKey`).
              routeKey: "admin-groups-create-action",
              capabilityId: "actionActivate",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: createOverlayAddress,
            }, {
              // The edit action: its dialog opens (`openActionKey`), and the Controller notes which group.
              routeKey: "admin-groups-edit-action",
              capabilityId: "actionActivate",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: editOverlayAddress,
            }, {
              routeKey: "admin-groups-edit-action-controller",
              capabilityId: "actionActivate",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: controllerAddress,
            }, {
              routeKey: "admin-groups-selection",
              capabilityId: "selectionChange",
              scope: "page",
              channel: "selection",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableSelection,
              receiver: controllerAddress,
            }, {
              // Asking for the condition state is what mounts the Controller for this Page.
              routeKey: "admin-groups-condition",
              capabilityId: "conditionStateRequest",
              scope: "page",
              channel: "condition",
              action: "reload",
              valueType: "none",
              receiver: controllerAddress,
            }],
            listens: [{
              // A newly created group has to appear without a manual refresh.
              routeKey: "admin-groups-reload",
              capabilityId: "reload",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: groupsTableAddress,
            }],
          },
        },
      }),
      nodes.widget({
        id: PHI_GROUPS_PAGE_WIDGET_IDS.widgetMembersTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        // Its own slot: one slot holds one direct node, so the two tables stack rather than collide.
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 1,
        sortOrder: 1,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.members.title,
        config: {
          ...buildPhiGroupMembersTable({
            labels,
            audience: "administration",
            tools: { mode: "self-contained", reset: false, reload: true },
            // The Form names the group itself, so a member can be added before any group is selected;
            // with one selected, it starts there (the Controller answers the Form's `valuesRequest`).
            toolbar: [{
              key: "addMember",
              label: labels.membership.title,
              icon: "plus",
              display: "icon",
              mode: "primary",
              execution: "signal",
              disabledWhen: { match: "any", conditions: [{
                source: "controller",
                controllerAddress,
                valuePath: "selectedGroupRetired",
                operator: "truthy",
                reason: labels.membership.retired,
              }] },
            }],
          }),
          signalRoutes: {
            emits: [{
              routeKey: "admin-groups-membership-action",
              capabilityId: "actionActivate",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: membershipOverlayAddress,
            }, {
              routeKey: "admin-groups-members-condition-request",
              capabilityId: "conditionStateRequest",
              scope: "page",
              channel: "condition",
              action: "reload",
              valueType: "none",
              receiver: controllerAddress,
            }],
            listens: [{
              routeKey: "admin-groups-members-condition-state",
              capabilityId: "conditionStateChange",
              scope: "page",
              channel: "condition",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
              receiver: membersTableAddress,
            }, {
              routeKey: "admin-groups-member-filter",
              capabilityId: "filtersChange",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: membersTableAddress,
            }, {
              // A membership written elsewhere on the page belongs in this list right away.
              routeKey: "admin-groups-member-reload",
              capabilityId: "reload",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: membersTableAddress,
            }],
          },
        },
      }),
      /*
       * The groups whose members belong to the selected group (owner, 2026-12-13), right under its
       * members: the rows that say "through" above come from here.
       */
      nodes.widget({
        id: PHI_GROUPS_PAGE_WIDGET_IDS.widgetMemberGroupsTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 2,
        sortOrder: 2,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.memberGroups.title,
        config: {
          ...buildPhiGroupMemberGroupsTable({ labels, controllerAddress }),
          signalRoutes: buildPhiGroupMemberGroupsTableRoutes("admin-groups", memberGroupsTableAddress, nestOverlayAddress, controllerAddress),
        },
      }),
      nodes.widget({
        id: PHI_GROUPS_PAGE_WIDGET_IDS.widgetTeamAccessTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 3,
        sortOrder: 3,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.teamAccess.title,
        config: {
          ...buildPhiGroupTeamAccessTable({ labels }),
          signalRoutes: {
            listens: [{
              routeKey: "admin-groups-team-access-filter",
              capabilityId: "filtersChange",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: teamAccessTableAddress,
            }],
          },
        },
      }),
      nodes.widget({
        id: PHI_GROUPS_PAGE_WIDGET_IDS.widgetInvitationsTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 4,
        sortOrder: 4,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.invitations.title,
        config: {
          ...buildPhiGroupInvitationsTable({ labels, controllerAddress }),
          signalRoutes: buildPhiGroupInvitationsTableRoutes("admin-groups", invitationsTableAddress, inviteOverlayAddress, controllerAddress),
        },
      }),
      /*
       * Accepted invitations of accounts that are not staff yet. The Site's Maintainer or Admin decides,
       * which is who reaches this Page; Core asks again on every decision.
       */
      nodes.widget({
        id: PHI_GROUPS_PAGE_WIDGET_IDS.widgetRequestsTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 5,
        sortOrder: 5,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.requests.title,
        config: {
          source: {
            providerKey: PHI_GRANTS_DATA_PROVIDER_KEY,
            resourceKey: PHI_GRANTS_RESOURCE_KEYS.joinRequests,
          },
          presentation: {
            title: labels.requests.title,
            description: labels.requests.description,
            layout: { mode: "auto", overflowX: "auto" },
            controlSize: "small",
            columns: [
              { key: "groupName", fieldKey: "groupName", title: labels.requests.group, sizing: { mode: "content", minWidth: 140 } },
              { key: "person", fieldKey: "person", title: labels.requests.person, sizing: { mode: "fill", minWidth: 160 } },
              { key: "email", fieldKey: "email", title: labels.columns.email, sizing: { mode: "content" } },
              { key: "level", fieldKey: "level", title: labels.columns.level, renderer: "badge", valueMap: buildPhiGroupLevelValueMap(labels), sizing: { mode: "content" } },
              { key: "requestedAt", fieldKey: "requestedAt", title: labels.requests.requested, renderer: "datetime", sizing: { mode: "content" } },
            ],
            emptyState: { title: labels.requests.empty, description: "" },
            footer: {
              template: labels.requests.footer,
              values: [{ key: "requests", value: { source: "core", fieldKey: "totalRows" } }],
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
              row: [{
                key: "approve",
                label: labels.actions.approve,
                icon: "antd:check",
                display: "icon",
                mode: "primary",
                execution: "provider",
                confirm: {
                  title: labels.actions.approveConfirmTitle,
                  description: labels.actions.approveConfirmText,
                  okText: labels.actions.approveConfirmOk,
                  cancelText: labels.actions.removeConfirmCancel,
                },
              }, {
                key: "decline",
                label: labels.actions.decline,
                icon: "antd:close",
                display: "icon",
                mode: "danger",
                execution: "provider",
                confirm: {
                  title: labels.actions.declineConfirmTitle,
                  description: labels.actions.declineConfirmText,
                  okText: labels.actions.declineConfirmOk,
                  cancelText: labels.actions.removeConfirmCancel,
                },
              }],
            },
          },
          signalRoutes: {
            // An approved request is a new member: the Controller reloads the lists that count them.
            emits: [{
              routeKey: "admin-groups-requests-mutation",
              capabilityId: "mutationChange",
              scope: "page",
              channel: "mutation",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableMutation,
              receiver: controllerAddress,
            }],
            listens: [{
              routeKey: "admin-groups-requests-reload",
              capabilityId: "reload",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: requestsTableAddress,
            }],
          },
        },
      }),
      ...createDialog.widgets,
      ...editDialog.widgets,
      ...membershipDialog.widgets,
      ...inviteDialog.widgets,
      ...nestDialog.widgets,
    ],
  };
}
