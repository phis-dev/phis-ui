import { PHI_TEXT_SOURCE_PRESET } from "../../../../helpers/text-source";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { PhiSiteGroupKind } from "../../../../constants/site-groups";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import {
  createPhiGroupsControllerAddress,
  PHI_GROUPS_CONTROLLER_INSTANCE_KEY,
  PHI_GROUPS_CONTROLLER_TYPE,
} from "../controller/address";
import {
  PHI_APP_GROUPS_PAGE_LAYOUT_IDS,
  PHI_APP_GROUPS_PAGE_OVERLAY_IDS,
  PHI_APP_GROUPS_PAGE_WIDGET_IDS,
} from "../addresses";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { getPhiGroupFormLabels } from "../labels";
import {
  buildPhiGroupInvitationsTable,
  buildPhiGroupInvitationsTableRoutes,
  buildPhiGroupKindColumn,
  buildPhiGroupLevelValueMap,
  buildPhiGroupMembersTable,
  buildPhiGroupEditAction,
  buildPhiGroupRetireAction,
  buildPhiGroupSettingColumns,
  buildPhiGroupsFooter,
} from "./group-tables";
import { canPhiViewerManageSomeGroup } from "../page-visibility";
import { canPhiViewerAccess, PHI_VIEWER_ACCESS_SITE_MAINTENANCE } from "../../../../types/access";
import {
  PHI_GROUPS_CREATE_PROJECT_FORM_DESCRIPTOR,
  PHI_GROUPS_EDIT_FORM_DESCRIPTOR,
  PHI_GROUPS_FORM_IDS,
  PHI_GROUPS_INVITATION_FORM_DESCRIPTOR,
} from "../forms";
import { buildPhiGroupFormDialog } from "./group-dialogs";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";

const SYNTHETIC_APP_GROUPS_REGION_IDS = {
  regionContent: -452,
} as const;

/**
 * The groups someone is in, and what their level lets them do.
 *
 * A self-report rather than an administration surface: the level is shown because it is the answer to
 * "why can I put files here and not there" -- a Contributor writes into the group's Space, a Member
 * sees it. Selecting a group shows who else is in it, which is what makes assigning work to a person
 * possible later. Managing a group happens in Site administration.
 */
export async function buildPhiDefaultAppGroupsPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const labels = await getPhiGroupFormLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  const controllerAddress = createPhiGroupsControllerAddress();
  const myGroupsTableAddress = createPhiSignalAddress("cms", PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetMyGroupsTable);
  const membersTableAddress = createPhiSignalAddress("cms", PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetMembersTable);
  const membershipFormAddress = createPhiSignalAddress("cms", PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetMembershipForm);
  const managesSomeGroup = canPhiViewerManageSomeGroup({
    siteWide: canPhiViewerAccess(runtime.viewer, PHI_VIEWER_ACCESS_SITE_MAINTENANCE),
    groupClaims: runtime.viewer.groupClaims,
  });
  const levelOptions = buildPhiGroupLevelValueMap(labels);
  const invitationsTableAddress = createPhiSignalAddress("cms", PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetInvitationsTable);
  const createOverlayAddress = createPhiSignalAddress("cms", PHI_APP_GROUPS_PAGE_OVERLAY_IDS.overlayCreateProject);
  const editOverlayAddress = createPhiSignalAddress("cms", PHI_APP_GROUPS_PAGE_OVERLAY_IDS.overlayEdit);
  const editFormAddress = createPhiSignalAddress("cms", PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetEditForm);
  const inviteOverlayAddress = createPhiSignalAddress("cms", PHI_APP_GROUPS_PAGE_OVERLAY_IDS.overlayInvite);

  const scaffold = buildPhiBasePageContentScaffold({
    page,
    regionId: SYNTHETIC_APP_GROUPS_REGION_IDS.regionContent,
  });

  const nodes = createPhiCmsPresetNodes(page);
  /*
   * What only somebody who manages a group is offered here: a Project of their own -- Core takes it from
   * a Manager of a Team or a Project and makes them its Manager -- and invitations into a Team they manage.
   * Whether they manage some group is read off the viewer's group claims; which kind it is the claims do
   * not say, so a Manager of Companies alone is offered the Project and told Core's refusal. Inviting
   * stands per selected group, on Core's own answer (`group.can.invite`, the Controller's condition).
   */
  const createDialog = managesSomeGroup ? buildPhiGroupFormDialog({
    nodes,
    labels,
    controllerAddress,
    workflow: "app-groups-create-project",
    ids: {
      overlay: PHI_APP_GROUPS_PAGE_OVERLAY_IDS.overlayCreateProject,
      body: PHI_APP_GROUPS_PAGE_LAYOUT_IDS.layoutCreateProject,
      footer: PHI_APP_GROUPS_PAGE_LAYOUT_IDS.layoutCreateProjectFooter,
      form: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetCreateProjectForm,
      commands: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetCreateProjectCommands,
    },
    text: { title: labels.project.title, submit: labels.project.title },
    formId: PHI_GROUPS_FORM_IDS.createProject,
    descriptor: PHI_GROUPS_CREATE_PROJECT_FORM_DESCRIPTOR,
    openActionKey: "createProject",
    overlayAddress: createOverlayAddress,
    formAddress: createPhiSignalAddress("cms", PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetCreateProjectForm),
    sortOrder: 0,
    submit: { mode: "signal", channel: "createValues" },
  }) : null;
  const inviteDialog = managesSomeGroup ? buildPhiGroupFormDialog({
    nodes,
    labels,
    controllerAddress,
    workflow: "app-groups-invite",
    ids: {
      overlay: PHI_APP_GROUPS_PAGE_OVERLAY_IDS.overlayInvite,
      body: PHI_APP_GROUPS_PAGE_LAYOUT_IDS.layoutInvite,
      footer: PHI_APP_GROUPS_PAGE_LAYOUT_IDS.layoutInviteFooter,
      form: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetInviteForm,
      commands: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetInviteCommands,
    },
    text: { title: labels.invite.title, submit: labels.invite.submit },
    formId: PHI_GROUPS_FORM_IDS.invitation,
    descriptor: PHI_GROUPS_INVITATION_FORM_DESCRIPTOR,
    openActionKey: "invite",
    overlayAddress: inviteOverlayAddress,
    formAddress: createPhiSignalAddress("cms", PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetInviteForm),
    sortOrder: 1,
    submit: { mode: "signal", channel: "inviteValues" },
  }) : null;
  const editDialog = managesSomeGroup ? buildPhiGroupFormDialog({
    nodes,
    labels,
    controllerAddress,
    workflow: "app-groups-edit",
    ids: {
      overlay: PHI_APP_GROUPS_PAGE_OVERLAY_IDS.overlayEdit,
      body: PHI_APP_GROUPS_PAGE_LAYOUT_IDS.layoutEdit,
      footer: PHI_APP_GROUPS_PAGE_LAYOUT_IDS.layoutEditFooter,
      form: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetEditForm,
      commands: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetEditCommands,
    },
    text: { title: labels.edit.title, submit: labels.edit.submit },
    formId: PHI_GROUPS_FORM_IDS.edit,
    descriptor: PHI_GROUPS_EDIT_FORM_DESCRIPTOR,
    openActionKey: "edit",
    overlayAddress: editOverlayAddress,
    formAddress: editFormAddress,
    sortOrder: 2,
    submit: { mode: "signal", channel: "editValues", valuesRequest: { channel: "editValuesRequest" } },
  }) : null;
  const dialogs = [createDialog, inviteDialog, editDialog].filter((dialog) => dialog !== null);
  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta: {
      title: { msgId: 0, source: "Groups", value: labels.mine.title },
      description: { msgId: 0, source: "The groups you belong to.", value: labels.mine.description },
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
        createResourceKey: managesSomeGroup ? "myGroups" : null,
        messages: {
          created: labels.messages.created,
          renamed: labels.messages.renamed,
          invitationSent: labels.messages.invitationSent,
          errors: labels.grantWords.errors,
        },
        signalRoutes: {
          emits: [
            ...(managesSomeGroup ? [
              {
                routeKey: "app-groups-controller-invitations-filters",
                capabilityId: "filtersChange",
                scope: "page" as const,
                channel: "filters",
                action: "change" as const,
                valueType: "json" as const,
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
                receiver: invitationsTableAddress,
              },
              {
                routeKey: "app-groups-controller-reload-invitations",
                capabilityId: "reload",
                scope: "page" as const,
                channel: "reload",
                action: "activate" as const,
                valueType: "none" as const,
                receiver: invitationsTableAddress,
              },
              {
                routeKey: "app-groups-controller-invitations-condition",
                capabilityId: "conditionStateChange",
                scope: "page" as const,
                channel: "condition",
                action: "change" as const,
                valueType: "json" as const,
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
                receiver: invitationsTableAddress,
              },
              {
                routeKey: "app-groups-controller-edit-values",
                capabilityId: "editValues",
                scope: "page" as const,
                channel: "values",
                action: "change" as const,
                valueType: "json" as const,
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
                receiver: editFormAddress,
              },
              ...([createOverlayAddress, inviteOverlayAddress, editOverlayAddress] as const).map((receiver, index) => ({
                routeKey: `app-groups-controller-dialog-close-${index}`,
                capabilityId: "dialogClose",
                scope: "page" as const,
                channel: "dialog",
                action: "close" as const,
                valueType: "none" as const,
                receiver,
              })),
            ] : []),
            {
              routeKey: "app-groups-controller-filters",
              capabilityId: "filtersChange",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: membersTableAddress,
            },
            {
              routeKey: "app-groups-controller-reload-my-groups",
              capabilityId: "reload",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: myGroupsTableAddress,
            },
            {
              routeKey: "app-groups-controller-reload-members",
              capabilityId: "reload",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: membersTableAddress,
            },
            {
              routeKey: "app-groups-controller-membership-submit",
              capabilityId: "membershipSubmit",
              scope: "page",
              channel: "submit",
              action: "activate",
              valueType: "none",
              receiver: membershipFormAddress,
            },
          ],
        },
      },
    }],
    overlays: dialogs.map((dialog) => dialog.overlay),
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode, ...dialogs.flatMap((dialog) => dialog.layouts)],
    contentWidgets: [
      nodes.widget({
        id: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetMyGroupsTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.mine.title,
        config: {
          source: {
            providerKey: PHI_GROUPS_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: "myGroups",
          },
          presentation: {
            layout: { mode: "auto", overflowX: "auto" },
            controlSize: "small",
            columns: [
              { key: "name", fieldKey: "name", title: labels.columns.name, sizing: { mode: "fill", minWidth: 200 } },
              buildPhiGroupKindColumn(labels),
              {
                key: "membershipFlags",
                fieldKey: "membershipFlags",
                title: labels.columns.level,
                renderer: "badge",
                valueMap: levelOptions,
                sizing: { mode: "content" },
              },
              { key: "spaceUsedBytes", fieldKey: "spaceUsedBytes", title: labels.columns.spaceUsed, sizing: { mode: "content" } },
              { key: "spaceQuotaBytes", fieldKey: "spaceQuotaBytes", title: labels.columns.spaceQuota, sizing: { mode: "content" } },
              // Present only for someone who manages a group: a switch nobody here may touch is worse
              // than no switch, so the column is left out rather than shown disabled.
              ...(managesSomeGroup ? buildPhiGroupSettingColumns(labels) : []),
            ],
            emptyState: { title: labels.mine.empty, description: labels.mine.emptyHint },
            footer: buildPhiGroupsFooter(labels),
          },
          features: {
            rowSelection: { mode: "single", preserveSelectedRowIdentities: true },
            pagination: { enabled: true, pageSize: 25, pageSizes: [25, 50, 100] },
            sorting: { mode: "none" },
            search: { enabled: false },
            ...(managesSomeGroup ? { editing: { mode: "cell" as const } } : {}),
            /*
             * A Manager runs the team and may end it, from the page they run it on. Putting one back is
             * not offered here and could not be: a retired group grants nothing, so it leaves this list
             * the moment it is retired -- and the level that would have allowed the return leaves with
             * it. Reactivation lives in administration, where retired groups are still listed.
             */
            actions: {
              rowLayout: "compact" as const,
              ...(managesSomeGroup ? {
                toolbar: [{
                  key: "createProject",
                  label: labels.project.title,
                  icon: "plus",
                  display: "icon" as const,
                  mode: "primary" as const,
                  execution: "signal" as const,
                }],
              } : {}),
              row: [
                // Every member may leave a group they are in, a Manager too; Core takes it as leaving.
                {
                  key: "leave",
                  label: labels.actions.leave,
                  icon: "antd:logout",
                  display: "icon" as const,
                  mode: "danger" as const,
                  execution: "provider" as const,
                  disabledWhen: { match: "any" as const, conditions: [
                    { source: "row" as const, valuePath: "local", operator: "falsy" as const, reason: labels.actions.leave },
                  ] },
                  confirm: {
                    title: labels.actions.leaveConfirmTitle,
                    description: labels.actions.leaveConfirmText,
                    okText: labels.actions.leaveConfirmOk,
                    cancelText: labels.actions.removeConfirmCancel,
                  },
                },
                // Core renames a Team for the Site's administration only; a Company or a Project, for its Manager.
                ...(managesSomeGroup ? [buildPhiGroupEditAction(labels, [
                  { valuePath: "manages", operator: "falsy" },
                  { valuePath: "local", operator: "falsy" },
                  { valuePath: "kind", operator: "equals", value: String(PhiSiteGroupKind.Team) },
                ])] : []),
                ...(managesSomeGroup ? [buildPhiGroupRetireAction(labels, [
                  { valuePath: "manages", operator: "falsy" },
                  { valuePath: "local", operator: "falsy" },
                ])] : []),
              ],
            },
          },
          signalRoutes: {
            emits: [...(managesSomeGroup ? [{
              // The `+`: the Project dialog opens on it (`openActionKey`).
              routeKey: "app-groups-create-project-action",
              capabilityId: "actionActivate",
              scope: "page" as const,
              channel: "action",
              action: "activate" as const,
              valueType: "json" as const,
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: createOverlayAddress,
            }, {
              // The edit action: its dialog opens (`openActionKey`), and the Controller notes which group.
              routeKey: "app-groups-edit-action",
              capabilityId: "actionActivate",
              scope: "page" as const,
              channel: "action",
              action: "activate" as const,
              valueType: "json" as const,
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: editOverlayAddress,
            }, {
              routeKey: "app-groups-edit-action-controller",
              capabilityId: "actionActivate",
              scope: "page" as const,
              channel: "action",
              action: "activate" as const,
              valueType: "json" as const,
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: controllerAddress,
            }] : []), {
              routeKey: "app-groups-selection",
              capabilityId: "selectionChange",
              scope: "page",
              channel: "selection",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableSelection,
              receiver: controllerAddress,
            }, {
              routeKey: "app-groups-condition",
              capabilityId: "conditionStateRequest",
              scope: "page",
              channel: "condition",
              action: "reload",
              valueType: "none",
              receiver: controllerAddress,
            }],
            listens: [{
              routeKey: "app-groups-reload",
              capabilityId: "reload",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: myGroupsTableAddress,
            }],
          },
        },
      }),
      nodes.widget({
        id: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetMembersTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 1,
        sortOrder: 1,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.members.title,
        config: {
          ...buildPhiGroupMembersTable({ labels, audience: "colleagues" }),
          signalRoutes: {
            listens: [{
              routeKey: "app-groups-member-filter",
              capabilityId: "filtersChange",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: membersTableAddress,
            }],
          },
        },
      }),
      nodes.widget({
        id: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetMembershipForm,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "form",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 2,
        sortOrder: 2,
        label: labels.membership.title,
        config: {
          formId: PHI_GROUPS_FORM_IDS.myMembership,
          formConfig: {},
          execution: { mode: "handler" },
          signalRoutes: {
            emits: [{
              routeKey: "app-groups-membership-success",
              capabilityId: "submitSuccess",
              scope: "page",
              channel: "submit",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult,
              receiver: controllerAddress,
            }],
            listens: [{
              routeKey: "app-groups-membership-submit",
              capabilityId: "submit",
              scope: "page",
              channel: "submit",
              action: "activate",
              valueType: "none",
              receiver: membershipFormAddress,
            }],
          },
        },
      }),
      nodes.widget({
        id: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetMembershipCommands,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "command-toolbar",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 3,
        sortOrder: 3,
        label: labels.membership.submit,
        flags: PhiCmsFlags.NoTranslate,
        config: {
          key: "app-groups-membership-commands",
          textSource: PHI_TEXT_SOURCE_PRESET,
          compact: false,
          wrap: true,
          showLabels: true,
          controlSize: "medium",
          buttons: [
            { key: "save", emits: [{ capabilityId: "command", value: "saveMembership" }], label: labels.membership.submit, variant: "primary", icon: "save" },
          ],
          signalRoutes: {
            emits: [{
              routeKey: "app-groups-membership-command",
              capabilityId: "command",
              scope: "page",
              channel: "command",
              action: "activate",
              valueType: "string",
              receiver: controllerAddress,
            }],
          },
        },
      }),
      // The invitations into the selected Team, for whoever may invite into it.
      ...(managesSomeGroup ? [nodes.widget({
        id: PHI_APP_GROUPS_PAGE_WIDGET_IDS.widgetInvitationsTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX + 4,
        sortOrder: 4,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.invitations.title,
        config: {
          ...buildPhiGroupInvitationsTable({ labels, controllerAddress }),
          signalRoutes: buildPhiGroupInvitationsTableRoutes("app-groups", invitationsTableAddress, inviteOverlayAddress, controllerAddress),
        },
      })] : []),
      ...dialogs.flatMap((dialog) => dialog.widgets),
    ],
  };
}
