import { PHI_TEXT_SOURCE_PRESET } from "../../../../helpers/text-source";
import {
  PHI_CMS_DEFAULT_SLOT_INDEX,
} from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes, type PhiCmsPresetDialogInput } from "../../../../helpers/cms-preset-nodes";
import type { PhiResolvedCmsPageTree, PhiCmsPageNode } from "../../../../types/cms";
import type { PhiCmsOverlayConfig } from "../../../../types/cms-overlay";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { getPhiAdminUsersPageLabels } from "./admin-users-label-set";
import { getPhiAdminUsersAccountLabels } from "./admin-users-account-label-set";
import { getPhiAdminUsersTableWidgetLabels } from "../../../../components/widgets/label-sets/admin-users";
import { PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS, PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { createPhiSignalAddress, createPhiSignalSubcontrolAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import {
  createPhiUserManagementControllerAddress,
  PHI_USER_MANAGEMENT_CONTROLLER_INSTANCE_KEY,
  PHI_USER_MANAGEMENT_CONTROLLER_TYPE,
} from "../controller/address";
import { PHI_USER_MANAGEMENT_FORM_IDS } from "../forms";
import {
  PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS,
  PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS,
  PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS,
} from "../addresses";
import { PHI_DIALOG_WIDTH_SINGLE_COLUMN } from "../../../../helpers/cms-dialog";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { getPhiUserManagementGrantLabels } from "./grants-label-set";
import { buildPhiGrantValueMap, buildPhiUserAccessTable } from "./grants-tables";
import {
  phiDialogCloseListenRoute,
  phiRecordOpenRoute,
  phiReloadListenRoute,
  phiSubmitListenRoute,
  phiTableActionRoute,
} from "../../../../helpers/preset-signal-routes";

const SYNTHETIC_ADMIN_USERS_REGION_IDS = {
  regionContent: -431,
} as const;

export async function buildPhiDefaultAdminUsersPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const labelOptions = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [labels, widgetLabels, grants, account] = await Promise.all([
    getPhiAdminUsersPageLabels(labelOptions),
    getPhiAdminUsersTableWidgetLabels(labelOptions),
    getPhiUserManagementGrantLabels(labelOptions),
    getPhiAdminUsersAccountLabels(labelOptions),
  ]);
  const controllerAddress = createPhiUserManagementControllerAddress();
  const tableAddress = createPhiSignalAddress("cms", PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetTable);
  /*
   * Account and Roles say nothing while the list shows customers only: every row is a customer, and a
   * customer holds no role and no level. Read from the Table's own filter (TABLES.md, "The Table's own
   * state"); a list of every account shows them.
   */
  const staffColumnsVisible = {
    source: "widget",
    widgetAddress: tableAddress,
    valuePath: "filters.accountType",
    operator: "notEquals",
    value: "customer",
    whenUnavailable: "matched",
  } as const;
  const createFormAddress = createPhiSignalAddress("cms", PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetCreateForm);
  const editFormAddress = createPhiSignalAddress("cms", PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetEditForm);
  const historyTableAddress = createPhiSignalAddress("cms", PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetHistoryTable);
  const accessTableAddress = createPhiSignalAddress("cms", PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetAccessTable);
  const readOnlyCondition = {
    source: "controller" as const,
    controllerAddress,
    valuePath: "permissions.readOnly",
    operator: "truthy" as const,
    reason: "Maintainers can inspect users but cannot change them.",
  };
  /*
   * The actions that change people are not shown to a Maintainer at all (owner, 2026-11-26): they read the
   * list and a user's login history, and a row of greyed-out buttons offers what they will never have.
   * What stays visible and locked is the cell editing, whose cells are the values they read.
   */
  const writableCondition = {
    source: "controller" as const,
    controllerAddress,
    valuePath: "permissions.readOnly",
    operator: "falsy" as const,
  };
  const selfEnabledCondition = {
    source: "row" as const,
    valuePath: "self",
    operator: "truthy" as const,
    reason: widgetLabels.enabledOptions.selfDisabled,
  };
  const controllerLoadingCondition = {
    source: "controller" as const,
    controllerAddress,
    valuePath: "ready",
    operator: "falsy" as const,
    reason: "User Management is still loading.",
  };
  const tokensTableAddress = createPhiSignalAddress("cms", PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetTokensTable);
  const identitiesTableAddress = createPhiSignalAddress("cms", PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetIdentitiesTable);
  const nodes = createPhiCmsPresetNodes(page);
  /*
   * The footer of a Form dialog: Cancel and the dialog's own Save, both told to the Controller, which
   * decides what a save means and when the dialog may close.
   */
  const commands = (mode: "create" | "edit"): NonNullable<PhiCmsPresetDialogInput["commands"]> => {
    const [widgetId, footerLayoutNodeId, saveLabel] = mode === "create"
      ? [PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetCreateCommands, PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutCreateFooter, widgetLabels.editor.createButton] as const
      : [PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetEditCommands, PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutEditFooter, widgetLabels.editor.saveButton] as const;
    return {
      footerLayoutNodeId,
      widgetId,
      label: `admin users ${mode} commands`,
      flags: PhiCmsFlags.NoTranslate,
      footerLabel: `admin users ${mode} modal footer`,
      config: {
        key: `admin-users-${mode}-commands`,
        textSource: PHI_TEXT_SOURCE_PRESET,
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "command", value: "cancel" }], label: widgetLabels.confirm.cancel, icon: "close" },
          { key: "save", emits: [{ capabilityId: "command", value: "save" }], label: saveLabel, variant: "primary", icon: "save" },
        ],
        signalRoutes: {
          emits: [{
            routeKey: `admin-users-${mode}-command`,
            capabilityId: "command",
            scope: "page",
            channel: `${mode}Command`,
            action: "activate",
            valueType: "string",
            receiver: controllerAddress,
          }],
          listens: [{
            routeKey: `admin-users-${mode}-save-loading`,
            capabilityId: "loading",
            scope: "page",
            channel: "submitting",
            action: "change",
            valueType: "boolean",
            receiver: createPhiSignalSubcontrolAddress("cms", widgetId, "save"),
          }],
        },
      },
    };
  };
  const dialog = (
    id: typeof PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS[keyof typeof PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS],
    rootLayoutNodeId: typeof PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS[keyof typeof PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS],
    title: string,
    geometry: Pick<PhiCmsOverlayConfig, "size" | "maxSize">,
    key: string,
    bodyLabel: string,
    formMode?: "create" | "edit",
  ) => nodes.dialog({
    id,
    bodyLayoutNodeId: rootLayoutNodeId,
    sortOrder: 0,
    label: key,
    body: { label: bodyLabel, config: { anchor: { horizontal: "left", vertical: "top" } } },
    ...(formMode ? { commands: commands(formMode) } : {}),
    config: {
      title,
      ...geometry,
      mountPolicy: "remount",
      closeMode: formMode ? "request" : "immediate",
      signalRoutes: {
        emits: [
          {
            routeKey: `${key}-state`,
            capabilityId: "openChange",
            scope: "page",
            channel: "state",
            action: "change",
            valueType: "boolean",
            receiver: controllerAddress,
          },
          ...(formMode ? [
            {
              routeKey: `${key}-close-request`,
              capabilityId: "closeRequest",
              scope: "page" as const,
              // The workflow's own channel, which is how the Controller knows whose close this is.
              channel: `${formMode}Dialog`,
              action: "close" as const,
              valueType: "json" as const,
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.overlayCloseRequest,
              receiver: controllerAddress,
            },
          ] : []),
        ],
        listens: [
          // The title the edit Form's record gives (`titleFromRecord`).
          ...(formMode === "edit" ? [{
            routeKey: `${key}-title`,
            capabilityId: "title",
            scope: "page" as const,
            channel: "title",
            action: "change" as const,
            valueType: "string" as const,
            receiver: createPhiSignalAddress("cms", id),
          }] : []),
          {
            routeKey: `${key}-open`,
            capabilityId: "open",
            scope: "page",
            channel: "dialog",
            action: "activate",
            valueType: "none",
            receiver: createPhiSignalAddress("cms", id),
          },
          phiDialogCloseListenRoute(`${key}-close`, createPhiSignalAddress("cms", id)),
        ],
      },
    },
  });
  const scaffold = buildPhiBasePageContentScaffold({
    page,
    regionId: SYNTHETIC_ADMIN_USERS_REGION_IDS.regionContent,
  });

  const overlayAddress = (id: typeof PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS[keyof typeof PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS]) =>
    createPhiSignalAddress("cms", id);
  const formWorkflowRoutes = ([
    ["create", createFormAddress, PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayCreate, PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetCreateCommands],
    ["edit", editFormAddress, PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayEdit, PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetEditCommands],
  ] as const).flatMap(([workflow, formAddress, overlayId, commandsId]) => [
    { routeKey: `admin-users-controller-${workflow}-dialog-open`, capabilityId: `${workflow}DialogOpen`, scope: "page" as const, channel: "dialog", action: "activate" as const, valueType: "none" as const, receiver: overlayAddress(overlayId) },
    { routeKey: `admin-users-controller-${workflow}-dialog-close`, capabilityId: `${workflow}DialogClose`, scope: "page" as const, channel: "dialog", action: "close" as const, valueType: "none" as const, receiver: overlayAddress(overlayId) },
    { routeKey: `admin-users-controller-${workflow}-form-submit`, capabilityId: `${workflow}FormSubmit`, scope: "page" as const, channel: "submit", action: "activate" as const, valueType: "none" as const, receiver: formAddress },
    { routeKey: `admin-users-controller-${workflow}-form-reset`, capabilityId: `${workflow}FormReset`, scope: "page" as const, channel: "reset", action: "activate" as const, valueType: "none" as const, receiver: formAddress },
    { routeKey: `admin-users-controller-${workflow}-save-submitting`, capabilityId: `${workflow}SaveSubmitting`, scope: "page" as const, channel: "submitting", action: "change" as const, valueType: "boolean" as const, receiver: createPhiSignalSubcontrolAddress("cms", commandsId, "save") },
    {
      routeKey: `admin-users-controller-${workflow}-dialog-condition`,
      capabilityId: `${workflow}DialogCondition`,
      scope: "page" as const,
      channel: "condition",
      action: "change" as const,
      valueType: "json" as const,
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
      receiver: overlayAddress(overlayId),
    },
  ]);

  const dialogs = [
    dialog(
      PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayCreate,
      PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutCreate,
      widgetLabels.editor.addTitle,
      { size: { width: PHI_DIALOG_WIDTH_SINGLE_COLUMN } },
      "admin-users-create-modal",
      "admin users create modal content",
      "create",
    ),
    dialog(
      PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayEdit,
      PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutEdit,
      widgetLabels.editor.editTitle,
      { size: { width: PHI_DIALOG_WIDTH_SINGLE_COLUMN } },
      "admin-users-edit-modal",
      "admin users edit modal content",
      "edit",
    ),
    dialog(
      PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayHistory,
      PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutHistory,
      widgetLabels.history.title,
      // A log of changes reads across: wide where the window is, and never more of it than nine tenths.
      { size: { width: 980 }, maxSize: { width: "90vw" } },
      "admin-users-history-modal",
      "admin users history modal content",
    ),
    /*
     * One person's access (0.12): Core roles with where they come from, and per Add-on the level and the
     * duties. The Admin changes any own grant, an Add-on's Manager their Add-on up to Editor; a Maintainer
     * reads. Core roles are changed in the person's record, as before.
     */
    dialog(
      PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayAccess,
      PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutAccess,
      grants.labels.access_title,
      { size: { width: 980 }, maxSize: { width: "90vw" } },
      "admin-users-access-modal",
      "admin users access modal content",
    ),
    dialog(
      PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayTokens,
      PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutTokens,
      account.tokens_title,
      // Nine columns sized by their content; narrower, the last one stands under the fixed actions.
      { size: { width: 1200 }, maxSize: { width: "90vw" } },
      "admin-users-tokens-modal",
      "admin users tokens modal content",
    ),
    dialog(
      PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayIdentities,
      PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutIdentities,
      account.identities_title,
      { size: { width: 720 }, maxSize: { width: "90vw" } },
      "admin-users-identities-modal",
      "admin users identities modal content",
    ),
  ];

  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta: {
      title: { msgId: 0, source: "Users", value: labels.pageTitle },
      description: { msgId: 0, source: "Manage local site users, roles, access, and login history.", value: labels.pageDescription },
    },
    /*
     * Whom the User Management Controller answers into: the three dialogs, the two Forms and their save
     * buttons, the users Table it reloads, and the login history it filters. The Page mounts the
     * Controller through this setting as well as configuring it.
     */
    controllerSettings: [{
      type: PHI_USER_MANAGEMENT_CONTROLLER_TYPE,
      instanceKey: PHI_USER_MANAGEMENT_CONTROLLER_INSTANCE_KEY,
      mountScope: "page",
      config: {
        signalRoutes: {
          emits: [
            ...formWorkflowRoutes,
            { routeKey: "admin-users-controller-history-dialog-open", capabilityId: "historyDialogOpen", scope: "page", channel: "dialog", action: "activate", valueType: "none", receiver: overlayAddress(PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayHistory) },
            { routeKey: "admin-users-controller-tokens-dialog-open", capabilityId: "tokensDialogOpen", scope: "page", channel: "dialog", action: "activate", valueType: "none", receiver: overlayAddress(PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayTokens) },
            { routeKey: "admin-users-controller-identities-dialog-open", capabilityId: "identitiesDialogOpen", scope: "page", channel: "dialog", action: "activate", valueType: "none", receiver: overlayAddress(PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayIdentities) },
            {
              routeKey: "admin-users-controller-identities-filters",
              capabilityId: "identitiesFilters",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: identitiesTableAddress,
            },
            { routeKey: "admin-users-controller-access-dialog-open", capabilityId: "accessDialogOpen", scope: "page", channel: "dialog", action: "activate", valueType: "none", receiver: overlayAddress(PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayAccess) },
            {
              routeKey: "admin-users-controller-access-filters",
              capabilityId: "accessFilters",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: accessTableAddress,
            },
            {
              routeKey: "admin-users-controller-edit-record",
              capabilityId: "editRecordOpen",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: editFormAddress,
            },
            {
              routeKey: "admin-users-controller-edit-form-condition",
              capabilityId: "editFormCondition",
              scope: "page",
              channel: "condition",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
              receiver: editFormAddress,
            },
            {
              routeKey: "admin-users-controller-history-filters",
              capabilityId: "historyFilters",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: historyTableAddress,
            },
            { routeKey: "admin-users-controller-users-reload", capabilityId: "usersReload", scope: "page", channel: "reload", action: "activate", valueType: "none", receiver: tableAddress },
          ],
        },
      },
    }],
    overlays: dialogs.map((built) => built.overlay),
    regions: [scaffold.region],
    layoutNodes: [
      scaffold.layoutNode,
      ...dialogs.flatMap((built) => built.layouts),
    ],
    contentWidgets: [
      nodes.widget({
        id: PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.tableLabel,
        config: {
          source: {
            providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: "users",
            // The words of a level ("Accounting: Manager"), as the grant Tables are handed them.
            params: { words: grants.words },
          },
          presentation: {
            controlSize: "small",
            borders: true,
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "enabled", fieldKey: "enabled", title: widgetLabels.columns.enabled, renderer: "switch", editor: { control: "switch" }, sizing: { mode: "content" }, sticky: "left" },
              { key: "name", fieldKey: "name", title: widgetLabels.columns.name, sortable: true, sizing: { mode: "fill" }, sticky: "left" },
              { key: "customerNumber", fieldKey: "customerNumber", title: widgetLabels.columns.customerNumber, renderer: "code", sizing: { mode: "content" } },
              { key: "email", fieldKey: "email", title: widgetLabels.columns.email, renderer: "email", sortable: true, sizing: { mode: "content" } },
              {
                // The account type first, then the Core roles the person holds, their own and their Teams'
                // (their own are what the edit Form saves). Staff is said by the type: every Core role makes it.
                key: "accountType",
                fieldKey: "accountTags",
                title: widgetLabels.columns.account,
                renderer: "tags",
                sizing: { mode: "content" },
                valueMap: {
                  ...grants.words.roles,
                  staff: widgetLabels.accountTypes.staff,
                  customer: widgetLabels.accountTypes.customer,
                },
                tagColorMap: {
                  staff: "default",
                  customer: "blue",
                  admin: "red",
                  maintainer: "orange",
                  author: "purple",
                  publisher: "gold",
                  builder: "lime",
                  supporter: "cyan",
                  accountant: "green",
                },
                visibleWhen: staffColumnsVisible,
              },
              {
                // Per ladder the effective level ("Accounting: Manager", "Shop: Editor"); customers hold none.
                key: "roleTags",
                fieldKey: "levelTags",
                title: widgetLabels.columns.roles,
                renderer: "tags",
                sizing: { mode: "content" },
                visibleWhen: staffColumnsVisible,
              },
              { key: "userFlagTags", fieldKey: "userFlagTags", title: widgetLabels.columns.userFlags, renderer: "tags", sizing: { mode: "content" } },
              { key: "siteFlagTags", fieldKey: "siteFlagTags", title: widgetLabels.columns.siteFlags, renderer: "tags", sizing: { mode: "content" } },
              { key: "lastLoginAt", fieldKey: "lastLoginAt", title: widgetLabels.columns.lastLogin, renderer: "datetime", sizing: { mode: "content" }, sortable: true },
              { key: "createdAt", fieldKey: "createdAt", title: widgetLabels.columns.created, renderer: "datetime", sizing: { mode: "content" }, sortable: true },
            ],
            emptyState: { title: widgetLabels.empty.title, description: widgetLabels.empty.text },
            footer: {
              template: widgetLabels.footer,
              values: [
                { key: "filteredUsers", value: { source: "core", fieldKey: "totalRows" } },
                { key: "siteUsers", value: { source: "provider", fieldKey: "siteTotal" } },
              ],
              align: "start",
            },
          },
          features: {
            search: { enabled: true, placeholder: widgetLabels.searchPlaceholder, debounceMs: 250 },
            filters: [
              {
                key: "accountType",
                type: "select",
                label: widgetLabels.columns.account,
                defaultValue: "staff",
                options: [
                  { value: "staff", label: widgetLabels.accountTypes.staff },
                  { value: "customer", label: widgetLabels.accountTypes.customer },
                ],
              },
              {
                key: "enabled",
                type: "select",
                label: widgetLabels.columns.enabled,
                options: [
                  { value: "enabled", label: widgetLabels.enabledOptions.enabled },
                  { value: "disabled", label: widgetLabels.enabledOptions.disabled },
                ],
              },
              {
                key: "ladder",
                type: "select",
                label: grants.labels.ladder_filter,
                description: grants.labels.ladder_filter_hint,
                optionsProvider: { providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderOptions },
              },
              {
                key: "minLevel",
                type: "select",
                label: grants.labels.min_level_filter,
                options: ["1", "3", "7", "15"].map((value) => ({ value, label: buildPhiGrantValueMap(grants.words)[value]! })),
              },
            ],
            pagination: { enabled: true, pageSize: 20, pageSizes: [10, 20, 50, 100] },
            sorting: { mode: "single", defaultSorts: [{ key: "createdAt", direction: "descending" }] },
            editing: { mode: "cell", disabledWhen: { match: "any", conditions: [readOnlyCondition, selfEnabledCondition] } },
            tools: { mode: "self-contained", reset: false, reload: true },
            actions: {
              toolbar: [{
                key: "create",
                label: widgetLabels.addLabel,
                icon: "plus",
                display: "icon",
                mode: "primary",
                execution: "signal",
                visibleWhen: writableCondition,
              }, {
                key: "tokens",
                label: account.tokens_action,
                icon: "antd:api",
                display: "icon",
                execution: "signal",
                // The token routes are the Site Admin's alone.
                visibleWhen: writableCondition,
              }],
              row: [
                {
                  key: "history",
                  label: widgetLabels.actions.history,
                  icon: "history",
                  display: "icon",
                  execution: "signal",
                  disabledWhen: controllerLoadingCondition,
                },
                {
                  key: "access",
                  label: grants.labels.access_action,
                  icon: "antd:safety-certificate",
                  display: "icon",
                  execution: "signal",
                  disabledWhen: controllerLoadingCondition,
                },
                {
                  key: "identities",
                  label: account.identities_action,
                  icon: "antd:link",
                  display: "icon",
                  execution: "signal",
                  disabledWhen: { match: "any", conditions: [
                    controllerLoadingCondition,
                    { source: "row" as const, valuePath: "self", operator: "truthy" as const, reason: account.identities_self },
                  ] },
                },
                {
                  key: "edit",
                  label: widgetLabels.actions.edit,
                  icon: "edit",
                  display: "icon",
                  execution: "signal",
                  visibleWhen: writableCondition,
                },
                {
                  key: "resetSecondFactor",
                  label: widgetLabels.actions.resetSecondFactor,
                  icon: "antd:unlock",
                  display: "icon",
                  mode: "danger",
                  execution: "provider",
                  visibleWhen: writableCondition,
                  confirm: {
                    title: widgetLabels.confirm.resetSecondFactorTitle,
                    description: widgetLabels.confirm.resetSecondFactorText,
                    okText: widgetLabels.confirm.resetSecondFactorOk,
                    cancelText: widgetLabels.confirm.cancel,
                  },
                },
                {
                  key: "delete",
                  label: widgetLabels.actions.delete,
                  icon: "antd:delete",
                  display: "icon",
                  mode: "danger",
                  execution: "provider",
                  visibleWhen: writableCondition,
                  confirm: {
                    title: widgetLabels.confirm.deleteTitle,
                    description: widgetLabels.confirm.deleteShared,
                    alert: {
                      level: "error",
                      title: widgetLabels.confirm.deleteIrreversible,
                    },
                    okText: widgetLabels.confirm.ok,
                    cancelText: widgetLabels.confirm.cancel,
                  },
                },
              ],
            },
          },
          signalRoutes: {
            emits: [
              phiTableActionRoute("admin-users-table-action", controllerAddress),
              {
                routeKey: "admin-users-table-condition-request",
                capabilityId: "conditionStateRequest",
                scope: "page",
                channel: "condition",
                action: "reload",
                valueType: "none",
                receiver: controllerAddress,
              },
            ],
            listens: [
              phiReloadListenRoute("admin-users-table-reload", tableAddress),
              {
                routeKey: "admin-users-table-condition-state",
                capabilityId: "conditionStateChange",
                scope: "page",
                channel: "condition",
                action: "change",
                valueType: "json",
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
                receiver: tableAddress,
              },
            ],
          },
        },
      }),
      ...([
        [PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetCreateForm, PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutCreate, PHI_USER_MANAGEMENT_FORM_IDS.create, createFormAddress, "create"],
        [PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetEditForm, PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutEdit, PHI_USER_MANAGEMENT_FORM_IDS.edit, editFormAddress, "edit"],
      ] as const).map(([id, parentLayoutNodeId, formId, formAddress, mode]) => nodes.widget({
        id,
        parentLayoutNodeId,
        typeKey: "form",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: `admin users ${mode} form`,
        config: {
          formId,
          formConfig: mode === "create"
            ? { initialValues: { roles: [] } }
            : {},
          execution: { mode: "handler" },
          source: mode === "edit" ? {
            providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: "users",
          } : null,
          openActionKey: "edit",
          // "Edit user · SKE-0010225"; a record without a number (a Site without a prefix) leaves the dialog's own title.
          ...(mode === "edit" ? {
            titleFromRecord: {
              template: { kind: "label", key: "editTitleWithNumber", fallback: widgetLabels.editor.editTitleWithNumber },
              field: "customerNumber",
            },
          } : {}),
          signalRoutes: {
            emits: [
              ...(mode === "edit" ? [{
                routeKey: "admin-users-edit-record-title",
                capabilityId: "recordTitle",
                scope: "page" as const,
                channel: "title",
                action: "change" as const,
                valueType: "string" as const,
                receiver: createPhiSignalAddress("cms", PHI_USER_MANAGEMENT_PAGE_OVERLAY_IDS.overlayEdit),
              }] : []),
              {
                routeKey: `admin-users-${mode}-success`,
                capabilityId: "submitSuccess",
                scope: "page",
                channel: `${mode}Submit`,
                action: "activate",
                valueType: "json",
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult,
                receiver: controllerAddress,
              },
              {
                routeKey: `admin-users-${mode}-submitting`,
                capabilityId: "submitting",
                scope: "page",
                channel: `${mode}Submitting`,
                action: "change",
                valueType: "boolean",
                receiver: controllerAddress,
              },
              {
                routeKey: `admin-users-${mode}-command`,
                capabilityId: "command",
                scope: "page",
                channel: `${mode}Command`,
                action: "activate",
                valueType: "string",
                receiver: controllerAddress,
              },
              {
                routeKey: `admin-users-${mode}-condition-request`,
                capabilityId: "conditionStateRequest",
                scope: "page",
                channel: "condition",
                action: "reload",
                valueType: "none",
                receiver: controllerAddress,
              },
            ],
            listens: [
              phiSubmitListenRoute(`admin-users-${mode}-submit`, formAddress),
              {
                routeKey: `admin-users-${mode}-reset`,
                capabilityId: "reset",
                scope: "page",
                channel: "reset",
                action: "activate",
                valueType: "none",
                receiver: formAddress,
              },
              ...(mode === "edit" ? [phiRecordOpenRoute("admin-users-edit-record", formAddress)] : []),
              {
                routeKey: `admin-users-${mode}-condition-state`,
                capabilityId: "conditionStateChange",
                scope: "page",
                channel: "condition",
                action: "change",
                valueType: "json",
                valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
                receiver: formAddress,
              },
            ],
          },
        },
      })),
      ...dialogs.flatMap((built) => built.widgets),
      nodes.widget({
        id: PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetHistoryTable,
        parentLayoutNodeId: PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutHistory,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: "admin users login history table",
        config: {
          source: {
            providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: "userSessions",
          },
          presentation: {
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "createdAt", fieldKey: "createdAt", title: widgetLabels.columns.login, renderer: "datetime", sizing: { mode: "content" } },
              { key: "status", fieldKey: "status", title: widgetLabels.columns.status, renderer: "badge", sizing: { mode: "content" } },
              { key: "lastSeenAt", fieldKey: "lastSeenAt", title: widgetLabels.columns.lastSeen, renderer: "datetime", sizing: { mode: "content" } },
              { key: "expiresAt", fieldKey: "expiresAt", title: widgetLabels.columns.expires, renderer: "datetime", sizing: { mode: "content" } },
              { key: "ipAddress", fieldKey: "ipAddress", title: widgetLabels.columns.ip, renderer: "code", sizing: { mode: "content" } },
              { key: "userAgent", fieldKey: "userAgent", title: widgetLabels.columns.userAgent, sizing: { mode: "fill" } },
            ],
            emptyState: { title: widgetLabels.history.empty, description: "" },
            footer: {
              template: widgetLabels.history.footer,
              values: [{ key: "logins", value: { source: "core", fieldKey: "totalRows" } }],
              align: "start",
            },
          },
          features: {
            pagination: { enabled: false, pageSize: 25 },
            sorting: { mode: "none" },
          },
          signalRoutes: {
            listens: [{
              routeKey: "admin-users-history-filter",
              capabilityId: "filtersChange",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: historyTableAddress,
            }],
          },
        },
      }),
      nodes.widget({
        id: PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetAccessTable,
        parentLayoutNodeId: PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutAccess,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: "admin users access table",
        config: {
          ...buildPhiUserAccessTable({
            grants,
            locale: runtime.locale.current,
            ladderColumn: true,
            emptyText: grants.labels.access_empty,
          }),
          signalRoutes: {
            // The users list shows the level tags this dialog changes.
            emits: [{
              routeKey: "admin-users-access-mutation",
              capabilityId: "mutationChange",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: tableAddress,
            }],
            listens: [{
              routeKey: "admin-users-access-filter",
              capabilityId: "filtersChange",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: accessTableAddress,
            }],
          },
        },
      }),
      nodes.widget({
        id: PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetTokensTable,
        parentLayoutNodeId: PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutTokens,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: "admin users tokens table",
        config: {
          source: {
            providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.memberTokens,
            params: { words: { token_not_found: account.token_not_found } },
          },
          presentation: {
            controlSize: "small",
            description: account.tokens_description,
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "name", fieldKey: "name", title: account.column_person, sizing: { mode: "content" } },
              { key: "email", fieldKey: "email", title: account.column_email, renderer: "email", sizing: { mode: "content" } },
              { key: "label", fieldKey: "label", title: account.column_label, sizing: { mode: "fill" } },
              {
                key: "scopes",
                fieldKey: "scopes",
                title: account.column_scopes,
                renderer: "tags",
                valueMap: {
                  read: account.scope_read,
                  content: account.scope_content,
                  structure: account.scope_structure,
                  publish: account.scope_publish,
                  members: account.scope_members,
                  settings: account.scope_settings,
                  commands: account.scope_commands,
                  media: account.scope_media,
                },
                sizing: { mode: "content" },
              },
              { key: "createdAt", fieldKey: "createdAt", title: account.column_created, renderer: "datetime", sizing: { mode: "content" } },
              { key: "expiresAt", fieldKey: "expiresAt", title: account.column_expires, renderer: "datetime", sizing: { mode: "content" } },
              { key: "lastUsedAt", fieldKey: "lastUsedAt", title: account.column_last_used, renderer: "datetime", sizing: { mode: "content" } },
              { key: "operatorIssued", fieldKey: "operatorIssued", title: account.column_operator, renderer: "checkbox", sizing: { mode: "content" } },
            ],
            emptyState: { title: account.tokens_empty, description: "" },
            footer: {
              template: account.tokens_footer,
              values: [{ key: "tokens", value: { source: "core", fieldKey: "totalRows" } }],
              align: "start",
            },
          },
          features: {
            pagination: { enabled: false, pageSize: 100 },
            sorting: { mode: "none" },
            tools: { mode: "self-contained", reload: true },
            actions: {
              row: [{
                key: "revoke",
                label: account.revoke_label,
                icon: "antd:delete",
                display: "icon",
                mode: "danger",
                execution: "provider",
                confirm: {
                  title: account.revoke_title,
                  description: account.revoke_text,
                  okText: account.revoke_ok,
                  cancelText: account.cancel,
                },
              }],
            },
          },
          signalRoutes: {
            listens: [phiReloadListenRoute("admin-users-tokens-reload", tokensTableAddress)],
          },
        },
      }),
      nodes.widget({
        id: PHI_USER_MANAGEMENT_PAGE_WIDGET_IDS.widgetIdentitiesTable,
        parentLayoutNodeId: PHI_USER_MANAGEMENT_PAGE_LAYOUT_IDS.layoutIdentities,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: "admin users sign-in providers table",
        config: {
          source: {
            providerKey: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS.identities,
            params: {
              words: {
                account_shared: account.account_shared,
                last_sign_in_method: account.last_sign_in_method,
                identity_not_found: account.identity_not_found,
              },
            },
          },
          presentation: {
            controlSize: "small",
            description: account.identities_description,
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              {
                key: "providerKey",
                fieldKey: "providerKey",
                title: account.column_provider,
                // Core's own providers by their names; any other shows its key.
                valueMap: { apple: "Apple", github: "GitHub", google: "Google", microsoft: "Microsoft" },
                sizing: { mode: "fill" },
              },
              { key: "createdAt", fieldKey: "createdAt", title: account.column_linked, renderer: "datetime", sizing: { mode: "content" } },
              { key: "lastUsedAt", fieldKey: "lastUsedAt", title: account.column_last_used, renderer: "datetime", sizing: { mode: "content" } },
            ],
            emptyState: { title: account.identities_empty, description: "" },
            footer: {
              template: account.identities_footer,
              values: [{ key: "identities", value: { source: "core", fieldKey: "totalRows" } }],
              align: "start",
            },
          },
          features: {
            pagination: { enabled: false, pageSize: 100 },
            sorting: { mode: "none" },
            actions: {
              row: [{
                key: "unlink",
                label: account.unlink_label,
                icon: "antd:stop",
                display: "icon",
                mode: "danger",
                execution: "provider",
                confirm: {
                  title: account.unlink_title,
                  description: account.unlink_text,
                  okText: account.unlink_ok,
                  cancelText: account.cancel,
                },
              }],
            },
          },
          signalRoutes: {
            listens: [{
              routeKey: "admin-users-identities-filter",
              capabilityId: "filtersChange",
              scope: "page",
              channel: "filters",
              action: "change",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableFilters,
              receiver: identitiesTableAddress,
            }],
          },
        },
      }),
    ],
  };
}
