import { PHI_TEXT_SOURCE_PRESET } from "../../../../helpers/text-source";
import {
  PHI_CMS_DEFAULT_SLOT_INDEX,
  PHI_CMS_SEQUENTIAL_LAYOUT_SLOTS,
} from "../../../../constants/cms-layout-types";
import { PHI_CMS_AREA_KEYS } from "../../../../constants/cms-areas";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import { PHI_DIALOG_WIDTH_SINGLE_COLUMN } from "../../../../helpers/cms-dialog";
import {
  phiDialogCloseListenRoute,
  phiOpenOnActionRoute,
  phiRecordOpenRoute,
  phiReloadOnSubmitRoute,
  phiReloadListenRoute,
  phiSubmitListenRoute,
  phiTableActionRoute,
} from "../../../../helpers/preset-signal-routes";
import { canPhiViewerAccess, PHI_VIEWER_ACCESS_PUBLISHING } from "../../../../types/access";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import type { PhiTableActionDefinition } from "../../../../types/table-widget";
import { createPhiSignalAddress } from "../../../../types/signals";
import {
  buildPhiBasePageContentScaffold,
  PHI_BASE_PAGE_LAYOUT_NODE_ID,
} from "../../../../components/regions/presets/phi-base-page-layout";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_EDITOR_TEXT_FORM_ID } from "../forms";
import {
  PHI_EDITOR_RUNTIME_MODULE_ID,
  PHI_EDITOR_TEXTS_DATA_PROVIDER_KEY,
  PHI_EDITOR_TEXTS_PAGE_PRESET_KEY,
  PHI_EDITOR_TEXTS_RESOURCE_KEY,
} from "../ids";
import { getPhiEditorTextsPageLabels } from "./editor-texts-label-set";

const SYNTHETIC_EDITOR_TEXTS_REGION_IDS = { regionContent: -564 } as const;

const NODE_KEYS = [
  "widgetTexts",
  "overlayEdit",
  "layoutEdit",
  "layoutEditFooter",
  "widgetEditForm",
  "widgetEditCommands",
] as const;

/**
 * The Texts list (phis-server CONTENT.md): every Widget text of the Site, searched in its words, with a
 * dialog to correct one. A Publisher publishes, sends back and takes off the live Site from a row, everybody
 * else submits and withdraws; Core refuses the rest anyway, so a viewer is offered only what is theirs.
 */
export async function buildPhiDefaultEditorTextsPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const labels = await getPhiEditorTextsPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  const ids = createPhiPresetCmsInstanceIdMap(
    { domain: "page", ownerModuleId: PHI_EDITOR_RUNTIME_MODULE_ID, presetKey: PHI_EDITOR_TEXTS_PAGE_PRESET_KEY },
    NODE_KEYS,
  );
  const publishes = canPhiViewerAccess(runtime.viewer, PHI_VIEWER_ACCESS_PUBLISHING);
  const tableAddress = createPhiSignalAddress("cms", ids.widgetTexts);
  const overlayAddress = createPhiSignalAddress("cms", ids.overlayEdit);
  const formAddress = createPhiSignalAddress("cms", ids.widgetEditForm);
  const source = { providerKey: PHI_EDITOR_TEXTS_DATA_PROVIDER_KEY, resourceKey: PHI_EDITOR_TEXTS_RESOURCE_KEY };

  const rowActions: PhiTableActionDefinition[] = [
    { key: "edit", label: labels.actions.edit, icon: "edit", display: "icon", execution: "signal" },
    ...(publishes
      ? [
        {
          key: "publish",
          label: labels.actions.publish,
          icon: "antd:cloud-upload",
          display: "icon",
          execution: "provider",
          disabledWhen: { source: "row", valuePath: "canPublish", operator: "falsy" },
          confirm: {
            title: labels.publish.title,
            description: labels.publish.description,
            okText: labels.actions.publish,
          },
        },
        {
          key: "sendBack",
          label: labels.actions.sendBack,
          icon: "antd:undo",
          display: "icon",
          execution: "provider",
          disabledWhen: { source: "row", valuePath: "canSendBack", operator: "falsy" },
          confirm: {
            title: labels.sendBack.title,
            description: labels.sendBack.description,
            okText: labels.actions.sendBack,
          },
        },
        {
          key: "takeOffLive",
          label: labels.actions.takeOffLive,
          icon: "antd:stop",
          display: "icon",
          execution: "provider",
          disabledWhen: { source: "row", valuePath: "canTakeOffLive", operator: "falsy" },
          confirm: {
            title: labels.takeOffLive.title,
            description: labels.takeOffLive.description,
            okText: labels.actions.takeOffLive,
          },
        },
      ] satisfies PhiTableActionDefinition[]
      : [
        {
          key: "submit",
          label: labels.actions.submit,
          icon: "antd:check",
          display: "icon",
          execution: "provider",
          disabledWhen: { source: "row", valuePath: "canSubmit", operator: "falsy" },
          confirm: {
            title: labels.submit.title,
            description: labels.submit.description,
            okText: labels.actions.submit,
          },
        },
        // Core lets every role that edits withdraw any submission; a Publisher does it with Send back.
        {
          key: "withdrawSubmission",
          label: labels.actions.withdrawSubmission,
          icon: "antd:undo",
          display: "icon",
          execution: "provider",
          disabledWhen: { source: "row", valuePath: "canSendBack", operator: "falsy" },
          confirm: {
            title: labels.withdrawSubmission.title,
            description: labels.withdrawSubmission.description,
            okText: labels.actions.withdrawSubmission,
          },
        },
      ] satisfies PhiTableActionDefinition[]),
    {
      key: "open",
      label: labels.actions.open,
      icon: "eye",
      display: "icon",
      execution: "link",
      hrefPath: "pageHref",
      visibleWhen: { source: "row", valuePath: "pageHref", operator: "truthy" },
    },
  ];

  const scaffold = buildPhiBasePageContentScaffold({
    page,
    regionId: SYNTHETIC_EDITOR_TEXTS_REGION_IDS.regionContent,
  });
  const nodes = createPhiCmsPresetNodes(page);
  const dialog = nodes.dialog({
    id: ids.overlayEdit,
    bodyLayoutNodeId: ids.layoutEdit,
    sortOrder: 0,
    label: "editor text modal",
    body: { label: "editor text modal content", config: { anchor: { horizontal: "center", vertical: "top" }, borders: false } },
    config: {
      title: labels.dialogTitle,
      size: { width: PHI_DIALOG_WIDTH_SINGLE_COLUMN },
      mountPolicy: "remount",
      closeMode: "immediate",
      openActionKey: "edit",
      signalRoutes: {
        listens: [
          phiOpenOnActionRoute("editor-text-overlay-open", overlayAddress),
          phiDialogCloseListenRoute("editor-text-overlay-close", overlayAddress),
        ],
      },
    },
    commands: {
      footerLayoutNodeId: ids.layoutEditFooter,
      widgetId: ids.widgetEditCommands,
      label: "editor text commands",
      flags: PhiCmsFlags.NoTranslate,
      footerLabel: "editor text modal footer",
      config: {
        key: "editor-text-commands",
        textSource: PHI_TEXT_SOURCE_PRESET,
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "close", value: null }], label: labels.form.cancel, icon: "close" },
          { key: "save", emits: [{ capabilityId: "submit", value: null }], label: labels.form.save, variant: "primary", icon: "save" },
        ],
        signalRoutes: {
          emits: [
            phiDialogCloseListenRoute("editor-text-cancel", overlayAddress),
            phiSubmitListenRoute("editor-text-save", formAddress),
          ],
        },
      },
    },
  });

  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    overlays: [dialog.overlay],
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode, ...dialog.layouts],
    contentWidgets: [
      nodes.widget({
        id: ids.widgetTexts,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_SEQUENTIAL_LAYOUT_SLOTS[1].slotIndex,
        sortOrder: 10,
        flags: PhiCmsFlags.NoTranslate,
        label: labels.widgetLabel,
        config: {
          source,
          presentation: {
            title: labels.title,
            // Behind the (i) too: the empty state that says it goes with the first row.
            description: labels.empty.text,
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              {
                key: "text",
                fieldKey: "text",
                title: labels.columns.text,
                sortable: true,
                sizing: { mode: "fill", minWidth: 320 },
              },
              { key: "where", fieldKey: "where", title: labels.columns.where, sizing: { mode: "content", minWidth: 160 } },
              {
                key: "state",
                fieldKey: "state",
                title: labels.columns.state,
                renderer: "badge",
                sortable: true,
                valueMap: labels.states,
                sizing: { mode: "content", minWidth: 104 },
              },
              { key: "writtenBy", fieldKey: "writtenBy", title: labels.columns.by, sortable: true, sizing: { mode: "content", minWidth: 140 } },
              { key: "writtenAt", fieldKey: "writtenAt", title: labels.columns.at, renderer: "datetime", sortable: true, sizing: { mode: "content", minWidth: 168 } },
            ],
            footer: {
              template: labels.footer,
              values: [{ key: "texts", value: { source: "core", fieldKey: "totalRows" } }],
              align: "start",
            },
            emptyState: { title: labels.empty.title, description: labels.empty.text },
            controlSize: "small",
          },
          features: {
            search: { enabled: true, placeholder: labels.searchPlaceholder },
            filters: [
              {
                key: "state",
                type: "select",
                label: labels.filters.state,
                options: [
                  { value: "all", label: labels.filters.all },
                  { value: "draft", label: labels.states.draft },
                  { value: "submitted", label: labels.states.submitted },
                  { value: "published", label: labels.states.published },
                  { value: "withdrawn", label: labels.states.withdrawn },
                ],
                defaultValue: "all",
              },
              {
                key: "area",
                type: "select",
                label: labels.filters.area,
                options: [
                  { value: "all", label: labels.filters.all },
                  ...PHI_CMS_AREA_KEYS.filter((area) => area !== "builder")
                    .map((area) => ({ value: area, label: labels.areas[area] ?? area })),
                ],
                defaultValue: "all",
              },
            ],
            pagination: { enabled: true, pageSize: 25, pageSizes: [25, 50, 100] },
            sorting: { mode: "single" },
            tools: { mode: "self-contained", reset: true, reload: true },
            actions: { toolbar: [], row: rowActions },
          },
          initialQuery: { filters: { state: "all", area: "all" } },
          signalRoutes: {
            emits: [phiTableActionRoute("editor-texts-table-action", overlayAddress), phiTableActionRoute("editor-texts-table-record", formAddress)],
            listens: [phiReloadListenRoute("editor-texts-table-reload", tableAddress)],
          },
        },
      }),
      nodes.widget({
        id: ids.widgetEditForm,
        parentLayoutNodeId: ids.layoutEdit,
        typeKey: "form",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 10,
        flags: PhiCmsFlags.NoTranslate,
        label: "editor text form",
        config: {
          formId: PHI_EDITOR_TEXT_FORM_ID,
          source,
          openActionKey: "edit",
          feedback: { mode: "message" },
          signalRoutes: {
            emits: [
              { routeKey: "editor-text-form-success-close", capabilityId: "submitSuccess", scope: "page", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
              phiReloadOnSubmitRoute("editor-text-form-success-reload", tableAddress),
              // A refused save -- the text was written past -- leaves a stale row behind.
              { routeKey: "editor-text-form-error-reload", capabilityId: "submitError", scope: "page", channel: "reload", action: "activate", valueType: "none", receiver: tableAddress },
            ],
            listens: [
              phiRecordOpenRoute("editor-text-form-open", formAddress),
              phiSubmitListenRoute("editor-text-form-submit", formAddress),
            ],
          },
        },
      }),
      ...dialog.widgets,
    ],
  };
}
