import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_OBSERVABILITY_RUNTIME_MODULE_ID } from "../ids";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { getPhiAdminLogsPageLabels } from "./admin-logs-label-set";
import { getPhiObservabilityLogsWidgetLabels } from "../../../../components/widgets/label-sets/observability-logs";
import { PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import { canPhiViewerAccess, PHI_VIEWER_ACCESS_SITE_ADMIN } from "../../../../types/access";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";

/** The cell action a log line's User cell sends, and what the account dialog listens for. */
const PHI_ADMIN_LOGS_USER_ACTION_KEY = "user";

const SYNTHETIC_ADMIN_LOGS_REGION_IDS = {
  regionContent: -441,
} as const;

const SYNTHETIC_ADMIN_LOGS_LAYOUT_IDS = createPhiPresetCmsInstanceIdMap({
  domain: "page",
  ownerModuleId: PHI_OBSERVABILITY_RUNTIME_MODULE_ID,
  presetKey: "admin-logs-page",
}, [
  "layoutDetail",
  "layoutUser",
]);

const SYNTHETIC_ADMIN_LOGS_OVERLAY_IDS = createPhiPresetCmsInstanceIdMap({
  domain: "page",
  ownerModuleId: PHI_OBSERVABILITY_RUNTIME_MODULE_ID,
  presetKey: "admin-logs-page",
}, [
  "overlayDetail",
  "overlayUser",
]);

const SYNTHETIC_ADMIN_LOGS_WIDGET_IDS = createPhiPresetCmsInstanceIdMap({
  domain: "page",
  ownerModuleId: PHI_OBSERVABILITY_RUNTIME_MODULE_ID,
  presetKey: "admin-logs-page",
}, [
  "widgetTable",
  "widgetDetail",
  "widgetUser",
]);

export async function buildPhiDefaultAdminLogsPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const translator = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [labels, widgetLabels] = await Promise.all([getPhiAdminLogsPageLabels(translator), getPhiObservabilityLogsWidgetLabels(translator)]);

  const scaffold = buildPhiBasePageContentScaffold({
    page,
    regionId: SYNTHETIC_ADMIN_LOGS_REGION_IDS.regionContent,
  });

  const nodes = createPhiCmsPresetNodes(page);
  const detailDialog = nodes.dialog({
    id: SYNTHETIC_ADMIN_LOGS_OVERLAY_IDS.overlayDetail,
    bodyLayoutNodeId: SYNTHETIC_ADMIN_LOGS_LAYOUT_IDS.layoutDetail,
    sortOrder: 0,
    label: "observability log detail modal",
    body: { label: "observability log detail modal content", config: { anchor: { horizontal: "left", vertical: "top" } } },
    config: {
      title: widgetLabels.detail.title,
      size: { width: 960 },
      mountPolicy: "lazy-keep",
      /*
       * Which row action this modal is for, which it has to say itself.
       *
       * The Table announces one thing -- a row action happened, and here is which one -- and every
       * listener decides whether it was meant: the Record Widget by its `openActionKey`, and this
       * Overlay by the same field. Left unsaid, a Table-shaped `open` opens for nothing rather than
       * for everything (`matchesOpenAction`), which is a modal that silently never comes up.
       */
      openActionKey: "view",
      signalRoutes: {
        emits: [{
          routeKey: "admin-logs-detail-modal-open-change",
          capabilityId: "openChange",
          scope: "page",
          channel: "state",
          action: "change",
          valueType: "boolean",
          receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetDetail),
        }],
        listens: [{
          routeKey: "admin-logs-detail-modal-open",
          capabilityId: "open",
          scope: "page",
          channel: "action",
          action: "activate",
          valueType: "json",
          valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
          receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_OVERLAY_IDS.overlayDetail),
        }],
      },
    },
  });

  /*
   * The small read-only account dialog a log line's User cell opens. Core's route for it is for Site
   * administrators only while a Maintainer reads the logs too, so for a Maintainer the tree has neither the
   * dialog nor the button: the number stays text.
   */
  const showUser = canPhiViewerAccess(runtime.viewer, PHI_VIEWER_ACCESS_SITE_ADMIN);
  const userDialog = showUser
    ? nodes.dialog({
        id: SYNTHETIC_ADMIN_LOGS_OVERLAY_IDS.overlayUser,
        bodyLayoutNodeId: SYNTHETIC_ADMIN_LOGS_LAYOUT_IDS.layoutUser,
        sortOrder: 1,
        label: "observability user modal",
        body: { label: "observability user modal content", config: { anchor: { horizontal: "left", vertical: "top" } } },
        config: {
          title: widgetLabels.user.title,
          size: { width: 480 },
          mountPolicy: "lazy-keep",
          openActionKey: PHI_ADMIN_LOGS_USER_ACTION_KEY,
          signalRoutes: {
            emits: [{
              routeKey: "admin-logs-user-modal-open-change",
              capabilityId: "openChange",
              scope: "page",
              channel: "state",
              action: "change",
              valueType: "boolean",
              receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetUser),
            }],
            listens: [{
              routeKey: "admin-logs-user-modal-open",
              capabilityId: "open",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_OVERLAY_IDS.overlayUser),
            }],
          },
        },
      })
    : null;

  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta: {
      title: { msgId: 0, source: "Logs", value: labels.pageTitle },
      description: { msgId: 0, source: "Inspect site-scoped runtime logs from the current site process.", value: labels.pageDescription },
    },
    overlays: [detailDialog.overlay, ...(userDialog ? [userDialog.overlay] : [])],
    regions: [scaffold.region],
    layoutNodes: [
      scaffold.layoutNode,
      ...detailDialog.layouts,
      ...(userDialog?.layouts ?? []),
    ],
    contentWidgets: [
      nodes.widget({
        id: SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.tableLabel,
        config: {
          source: {
            providerKey: PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: "logs",
          },
          presentation: {
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "ts", fieldKey: "ts", title: widgetLabels.columns.time, renderer: "datetime", sizing: { mode: "content" } },
              {
                key: "level",
                fieldKey: "level",
                title: widgetLabels.columns.level,
                renderer: "badge",
                valueMap: widgetLabels.levelOptions,
                tagColorMap: {
                  debug: "success",
                  info: "processing",
                  warn: "warning",
                  error: "error",
                },
                sizing: { mode: "content" },
              },
              { key: "service", fieldKey: "service", title: widgetLabels.columns.service, renderer: "badge", sizing: { mode: "content" } },
              { key: "event", fieldKey: "event", title: widgetLabels.columns.event, renderer: "code", sizing: { mode: "content" } },
              { key: "area", fieldKey: "area", title: widgetLabels.columns.area, sizing: { mode: "content" } },
              {
                key: "userId",
                fieldKey: "userId",
                title: widgetLabels.columns.user,
                sizing: { mode: "content" },
                ...(showUser ? { cellAction: { actionKey: PHI_ADMIN_LOGS_USER_ACTION_KEY, identityFieldKey: "userId" } } : {}),
              },
              { key: "message", fieldKey: "message", title: widgetLabels.columns.message, sizing: { mode: "fill", minWidth: 320 } },
            ],
            emptyState: {
              title: widgetLabels.empty.title,
              description: widgetLabels.empty.text,
            },
            // How many entries the window holds; where the Provider cut it, the line says so too.
            footer: {
              template: widgetLabels.countFooter,
              values: [{ key: "total", value: { source: "core", fieldKey: "totalRows" } }],
              variants: [{
                when: { value: { source: "provider", fieldKey: "truncated" }, operator: "truthy" },
                template: widgetLabels.truncatedFooter,
                values: [
                  { key: "total", value: { source: "core", fieldKey: "totalRows" } },
                  { key: "limit", value: { source: "provider", fieldKey: "recordLimit" } },
                ],
              }],
            },
            controlSize: "small",
          },
          features: {
            search: {
              enabled: true,
              placeholder: widgetLabels.searchPlaceholder,
              debounceMs: 250,
            },
            filters: [
              {
                key: "service",
                type: "select",
                label: widgetLabels.serviceLabel,
                options: [
                  { value: "phis", label: widgetLabels.serviceOptions.server },
                  { value: "site", label: widgetLabels.serviceOptions.site },
                  { value: "ui", label: widgetLabels.serviceOptions.shared },
                ],
              },
              {
                key: "level",
                type: "select",
                multiple: true,
                label: widgetLabels.levelLabel,
                defaultValue: ["warn", "error"],
                options: [
                  { value: "debug", label: widgetLabels.levelOptions.debug },
                  { value: "info", label: widgetLabels.levelOptions.info },
                  { value: "warn", label: widgetLabels.levelOptions.warn },
                  { value: "error", label: widgetLabels.levelOptions.error },
                ],
              },
              { key: "requestId", type: "text", label: widgetLabels.requestIdLabel },
              {
                key: "since",
                type: "select",
                label: widgetLabels.timeWindowLabel,
                defaultValue: "1 hour ago",
                options: [
                  { value: "1 hour ago", label: widgetLabels.timeWindowOptions.lastHour },
                  { value: "6 hours ago", label: widgetLabels.timeWindowOptions.last6Hours },
                  { value: "24 hours ago", label: widgetLabels.timeWindowOptions.last24Hours },
                  { value: "7 days ago", label: widgetLabels.timeWindowOptions.last7Days },
                  { value: "30 days ago", label: widgetLabels.timeWindowOptions.last30Days },
                ],
              },
            ],
            pagination: {
              enabled: true,
              pageSize: 25,
              pageSizes: [25, 50, 100],
            },
            sorting: { mode: "none" },
            tools: { mode: "self-contained", reload: true },
            actions: {
              row: [{ key: "view", label: widgetLabels.detail.title, icon: "eye", display: "icon", execution: "signal" }],
            },
          },
          signalRoutes: {
            emits: [{
              routeKey: "admin-logs-table-view-detail",
              capabilityId: "actionActivate",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetDetail),
            }, {
              routeKey: "admin-logs-table-open-detail-overlay",
              capabilityId: "actionActivate",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_OVERLAY_IDS.overlayDetail),
            }, ...(showUser
              ? [{
                  routeKey: "admin-logs-table-open-user-record",
                  capabilityId: "actionActivate",
                  scope: "page" as const,
                  channel: "action" as const,
                  action: "activate" as const,
                  valueType: "json" as const,
                  valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
                  receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetUser),
                }, {
                  routeKey: "admin-logs-table-open-user-overlay",
                  capabilityId: "actionActivate",
                  scope: "page" as const,
                  channel: "action" as const,
                  action: "activate" as const,
                  valueType: "json" as const,
                  valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
                  receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_OVERLAY_IDS.overlayUser),
                }]
              : [])],
          },
        },
      }),
      nodes.widget({
        id: SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetDetail,
        parentLayoutNodeId: SYNTHETIC_ADMIN_LOGS_LAYOUT_IDS.layoutDetail,
        typeKey: "record",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Set, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: "observability log record",
        config: {
          source: {
            providerKey: PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_KEYS.table,
            resourceKey: "logs",
          },
          openActionKey: "view",
          presentation: {
            appearance: "grid",
            columns: 2,
            fields: [
              { key: "ts", fieldKey: "ts", label: widgetLabels.columns.time, renderer: "datetime" },
              {
                key: "level",
                fieldKey: "level",
                label: widgetLabels.columns.level,
                renderer: "badge",
                valueMap: widgetLabels.levelOptions,
                // The same map the column above uses, so a debug line is not green in one place and grey in the other.
                tagColorMap: {
                  debug: "success",
                  info: "processing",
                  warn: "warning",
                  error: "error",
                },
              },
              { key: "service", fieldKey: "service", label: widgetLabels.columns.service, renderer: "badge" },
              { key: "event", fieldKey: "event", label: widgetLabels.columns.event, renderer: "code" },
              { key: "area", fieldKey: "area", label: widgetLabels.columns.area },
              { key: "userId", fieldKey: "userId", label: widgetLabels.columns.user },
              { key: "requestId", fieldKey: "requestId", label: widgetLabels.columns.requestId },
              { key: "method", fieldKey: "method", label: widgetLabels.detail.method },
              { key: "path", fieldKey: "path", label: widgetLabels.detail.path },
              { key: "status", fieldKey: "status", label: widgetLabels.detail.status },
              { key: "message", fieldKey: "message", label: widgetLabels.columns.message, full: true },
              { key: "meta", fieldKey: "meta", label: widgetLabels.detail.meta, renderer: "json", full: true },
              { key: "error", fieldKey: "error", label: widgetLabels.detail.error, renderer: "json", full: true },
            ],
          },
          signalRoutes: {
            listens: [{
              routeKey: "admin-logs-detail-record-open",
              capabilityId: "recordOpen",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetDetail),
            }, {
              routeKey: "admin-logs-detail-modal-closed",
              capabilityId: "close",
              scope: "page",
              channel: "state",
              action: "change",
              valueType: "boolean",
              receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetDetail),
            }],
          },
        },
      }),
      ...(showUser
        ? [nodes.widget({
            id: SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetUser,
            parentLayoutNodeId: SYNTHETIC_ADMIN_LOGS_LAYOUT_IDS.layoutUser,
            typeKey: "record",
            slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
            sortOrder: 0,
            // The Module's Label Set, translated already.
            flags: PhiCmsFlags.NoTranslate,
            label: "observability user record",
            config: {
              source: {
                providerKey: PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_KEYS.table,
                resourceKey: "users",
              },
              openActionKey: PHI_ADMIN_LOGS_USER_ACTION_KEY,
              presentation: {
                appearance: "list",
                columns: 1,
                fields: [
                  { key: "name", fieldKey: "name", label: widgetLabels.user.name },
                  { key: "email", fieldKey: "email", label: widgetLabels.user.email, renderer: "email" },
                  { key: "companyName", fieldKey: "companyName", label: widgetLabels.user.company },
                  { key: "customerNumber", fieldKey: "customerNumber", label: widgetLabels.user.customerNumber },
                  {
                    key: "status",
                    fieldKey: "status",
                    label: widgetLabels.user.status,
                    renderer: "badge",
                    valueMap: widgetLabels.user.statusOptions,
                    tagColorMap: { active: "success", blocked: "warning", deleted: "default", forbidden: "error" },
                  },
                  { key: "roles", fieldKey: "roles", label: widgetLabels.user.roles, renderer: "tags", valueMap: widgetLabels.user.roles_by_value },
                  { key: "id", fieldKey: "id", label: widgetLabels.user.number },
                ],
              },
              signalRoutes: {
                listens: [{
                  routeKey: "admin-logs-user-record-open",
                  capabilityId: "recordOpen",
                  scope: "page",
                  channel: "action",
                  action: "activate",
                  valueType: "json",
                  valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
                  receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetUser),
                }, {
                  routeKey: "admin-logs-user-modal-closed",
                  capabilityId: "close",
                  scope: "page",
                  channel: "state",
                  action: "change",
                  valueType: "boolean",
                  receiver: createPhiSignalAddress("cms", SYNTHETIC_ADMIN_LOGS_WIDGET_IDS.widgetUser),
                }],
              },
            },
          })]
        : []),
    ],
  };
}
