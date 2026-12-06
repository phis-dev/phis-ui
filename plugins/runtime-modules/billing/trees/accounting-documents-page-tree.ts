import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes, type PhiCmsPresetPageNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import type { PhiCmsFormWidgetSuccessText } from "../../../../types/core-widget-placements";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { createPhiSignalAddress, createPhiSignalSubcontrolAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { canPhiViewerAccess } from "../../../../types/access";
import { PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS, PHI_SITE_MEMBER_SEARCH_MIN_CHARS } from "../../../../constants/core-data-provider-keys";
import {
  PHI_BILLING_DOCUMENT_RESOURCE_KEYS,
  PHI_BILLING_FORM_IDS,
  PHI_BILLING_PAGE_PRESET_KEYS,
  PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_BILLING_RUNTIME_MODULE_ID,
  PHI_BILLING_SETTLEMENT_RESOURCE_KEY,
} from "../ids";
import { PHI_BILLING_RUNTIME_MODULE_FORMS } from "../forms";
import { PHI_BILLING_STAFF_ACCESS } from "../access";
import { getPhiBillingAccountingDocumentsPageLabels, getPhiBillingDocumentLabels } from "../labels";
import {
  buildPhiBillingDocumentColumns,
  buildPhiBillingDocumentMarksColumn,
  buildPhiBillingDocumentFooter,
  buildPhiBillingDocumentOpenActions,
  buildPhiBillingDocumentParams,
  PHI_BILLING_DOCUMENT_COLORS,
} from "./document-table";

const SYNTHETIC_REGION_ID = -586;

const PRESET = {
  domain: "page",
  ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
  presetKey: PHI_BILLING_PAGE_PRESET_KEYS.accountingDocuments,
} as const;

const LAYOUT_IDS = createPhiPresetCmsInstanceIdMap(PRESET, ["layoutDetail"]);
const OVERLAY_IDS = createPhiPresetCmsInstanceIdMap(PRESET, ["overlayDetail"]);
const WIDGET_IDS = createPhiPresetCmsInstanceIdMap(PRESET, ["widgetTable", "widgetDetail"]);

/** The row actions that open the payment and write-off dialogs; each dialog and its Form answer to their own. */
const SETTLE_ACTION_KEY = "settle";
const WRITE_OFF_ACTION_KEY = "writeOff";

/** The nodes of one Form dialog, by its key: the Overlay, its Body and Footer, the Form and the Footer's toolbar. */
function formDialogIds(key: string) {
  return createPhiPresetCmsInstanceIdMap(PRESET, [key, `${key}Body`, `${key}Footer`, `${key}Form`, `${key}Commands`]);
}

/**
 * A Form dialog of the Page, opened by a Table row action on one document: `dialog` on the preset nodes
 * gives the Overlay as wide as its Form, its Body, Footer and the Footer's Command Toolbar (THIRD_PARTY_MODULES.md,
 * "Dialogs"; the reference is `phis-licenses`, `src/trees/form-dialog.ts`), and the Form placed in the Body
 * reads the row's `settlement` record as the dialog opens, names the document in the title, and on success
 * says so, closes the dialog and has the Table read again.
 */
function buildFormDialog(nodes: PhiCmsPresetPageNodes, input: {
  key: string;
  sortOrder: number;
  actionKey: string;
  formId: (typeof PHI_BILLING_FORM_IDS)[keyof typeof PHI_BILLING_FORM_IDS];
  title: string;
  titleOf: { key: string; fallback: string };
  submitLabel: string;
  cancelLabel: string;
  savedMessage: PhiCmsFormWidgetSuccessText;
  tableAddress: ReturnType<typeof createPhiSignalAddress>;
}) {
  const { key } = input;
  const ids = formDialogIds(key);
  const overlayAddress = createPhiSignalAddress("cms", ids[key]);
  const formAddress = createPhiSignalAddress("cms", ids[`${key}Form`]);
  const saveAddress = createPhiSignalSubcontrolAddress("cms", ids[`${key}Commands`], "submit");
  const form = PHI_BILLING_RUNTIME_MODULE_FORMS.find((entry) => entry.formId === input.formId);
  if (!form) throw new Error(`The billing Form "${input.formId}" is not registered.`);
  const dialog = nodes.dialog({
    id: ids[key],
    bodyLayoutNodeId: ids[`${key}Body`],
    sortOrder: input.sortOrder,
    label: input.title,
    body: { label: input.title, form },
    config: {
      // Until the record names the document.
      title: input.title,
      // Every opening reads the document anew, and with it a new idempotency key.
      mountPolicy: "remount",
      // Nothing is mounted to answer a close request; while the Form saves, the dialog is busy and stays.
      closeMode: "immediate",
      openActionKey: input.actionKey,
      signalRoutes: {
        listens: [
          // The Table's own action channel, filtered by `openActionKey`: without it the dialog would open for every action.
          {
            routeKey: `${key}-open`,
            capabilityId: "open",
            scope: "page",
            channel: "action",
            action: "activate",
            valueType: "json",
            valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
            receiver: overlayAddress,
          },
          { routeKey: `${key}-close`, capabilityId: "close", scope: "page", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
          { routeKey: `${key}-busy`, capabilityId: "busy", scope: "page", channel: "busy", action: "change", valueType: "boolean", receiver: overlayAddress },
          { routeKey: `${key}-title`, capabilityId: "title", scope: "page", channel: "title", action: "change", valueType: "string", receiver: overlayAddress },
        ],
      },
    },
    commands: {
      footerLayoutNodeId: ids[`${key}Footer`],
      widgetId: ids[`${key}Commands`],
      label: input.title,
      flags: PhiCmsFlags.NoTranslate,
      config: {
        key: `${key}-commands`,
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "close", value: null }], label: input.cancelLabel, icon: "close" },
          { key: "submit", emits: [{ capabilityId: "submit", value: null }], label: input.submitLabel, variant: "primary" },
        ],
        signalRoutes: {
          emits: [
            { routeKey: `${key}-cancel`, capabilityId: "close", scope: "page", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
            { routeKey: `${key}-commands-submit`, capabilityId: "submit", scope: "page", channel: "submit", action: "activate", valueType: "none", receiver: formAddress },
          ],
          listens: [
            { routeKey: `${key}-commands-submit-loading`, capabilityId: "loading", scope: "page", channel: "loading", action: "change", valueType: "boolean", receiver: saveAddress },
          ],
        },
      },
    },
  });
  const formWidget = nodes.widget({
    id: ids[`${key}Form`],
    parentLayoutNodeId: ids[`${key}Body`],
    typeKey: "form",
    slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
    sortOrder: 0,
    label: input.title,
    flags: PhiCmsFlags.NoTranslate,
    config: {
      formId: input.formId,
      formConfig: {},
      // The Footer presses the Form; a second button in the Body would be a second way to do the same.
      submit: "external",
      feedback: { mode: "message", successText: input.savedMessage },
      execution: { mode: "handler" },
      source: { providerKey: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.documents, resourceKey: PHI_BILLING_SETTLEMENT_RESOURCE_KEY },
      openActionKey: input.actionKey,
      titleFromRecord: { template: { kind: "label", key: input.titleOf.key, fallback: input.titleOf.fallback }, field: "document" },
      signalRoutes: {
        emits: [
          { routeKey: `${key}-success-close`, capabilityId: "submitSuccess", scope: "page", channel: "dialog", action: "close", valueType: "none", receiver: overlayAddress },
          // The Table's reload listener takes no value, and a listener matches on the value type too.
          { routeKey: `${key}-success-reload`, capabilityId: "submitSuccess", scope: "page", channel: "reload", action: "activate", valueType: "none", receiver: input.tableAddress },
          { routeKey: `${key}-busy-emit`, capabilityId: "submitting", scope: "page", channel: "busy", action: "change", valueType: "boolean", receiver: overlayAddress },
          { routeKey: `${key}-submit-loading`, capabilityId: "submitting", scope: "page", channel: "loading", action: "change", valueType: "boolean", receiver: saveAddress },
          { routeKey: `${key}-record-title`, capabilityId: "recordTitle", scope: "page", channel: "title", action: "change", valueType: "string", receiver: overlayAddress },
        ],
        listens: [
          { routeKey: `${key}-submit`, capabilityId: "submit", scope: "page", channel: "submit", action: "activate", valueType: "none", receiver: formAddress },
          {
            routeKey: `${key}-record-open`,
            capabilityId: "recordOpen",
            scope: "page",
            channel: "action",
            action: "activate",
            valueType: "json",
            valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
            receiver: formAddress,
          },
        ],
      },
    },
  });
  return {
    overlay: dialog.overlay,
    layouts: dialog.layouts,
    widgets: [...dialog.widgets, formWidget],
    // The Table's one announcement reaches the dialog and its Form; each decides by the action's key.
    tableEmits: [tableActionRoute(`billing-documents-table-open-${key}`, overlayAddress), tableActionRoute(`billing-documents-table-record-${key}`, formAddress)],
  };
}

function tableActionRoute(routeKey: string, receiver: ReturnType<typeof createPhiSignalAddress>) {
  return {
    routeKey,
    capabilityId: "actionActivate",
    scope: "page" as const,
    channel: "action",
    action: "activate" as const,
    valueType: "json" as const,
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
    receiver,
  };
}

/**
 * The Accounting page `Documents` of the Billing Module, for Admin and Accountant: every billing document
 * of the Site (`GET /api/site/accounting/billing-documents`) as one Table, filtered by person -- Core turns
 * the member into their subject -- issuer, kind, source Add-on, the period issued, state and payment
 * state, and searched by number, reference and description.
 *
 * Details (row) opens a read-only record: the structured content written out, the file, the series, the
 * invoice it refers to and the documents that refer to it, its reminders, the money received and a
 * write-off with who recorded them, why it was voided, and while Core renders its file, how that stands. Open and Download go to Core's signed address; Retry starts fetching a
 * Provider's document again whose fetching was given up.
 *
 * For a merchant's document with something open, "Record a payment" and "Write off" open a Form dialog each
 * (`POST .../billing-documents/{id}/settlements` and `.../write-off`, owner, 2026-12-06): Core keeps the
 * document's content as issued and derives its payment state from what is recorded here.
 */
export async function buildPhiBillingAccountingDocumentsPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const translator = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [labels, documents] = await Promise.all([
    getPhiBillingAccountingDocumentsPageLabels(translator),
    getPhiBillingDocumentLabels(translator),
  ]);
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: SYNTHETIC_REGION_ID });
  const pageMeta = {
    title: { msgId: 0, source: "Documents", value: labels.pageTitle },
    description: {
      msgId: 0,
      source: "Every billing document of the site: the payment provider's, the shop's and every issuer's.",
      value: labels.pageDescription,
    },
  };
  if (!canPhiViewerAccess(runtime.viewer, PHI_BILLING_STAFF_ACCESS)) {
    return {
      page: nodes.page({ pageType: PhiCmsPageType.Standard }),
      pageMeta,
      regions: [scaffold.region],
      layoutNodes: [scaffold.layoutNode],
      overlays: [],
      contentWidgets: [nodes.widget({
        id: WIDGET_IDS.widgetTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "simple-text",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: labels.pageTitle,
        flags: PhiCmsFlags.NoTranslate,
        config: { text: labels.notStaff, tone: "secondary" },
      })],
    };
  }

  const tableAddress = createPhiSignalAddress("cms", WIDGET_IDS.widgetTable);
  const detailAddress = createPhiSignalAddress("cms", WIDGET_IDS.widgetDetail);
  const overlayAddress = createPhiSignalAddress("cms", OVERLAY_IDS.overlayDetail);
  const source = {
    providerKey: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.documents,
    resourceKey: PHI_BILLING_DOCUMENT_RESOURCE_KEYS.site,
    params: buildPhiBillingDocumentParams(documents),
  };
  const option = (entries: Readonly<Record<string, string>>) =>
    Object.entries(entries).map(([value, label]) => ({ value, label }));

  const detailDialog = nodes.dialog({
    id: OVERLAY_IDS.overlayDetail,
    bodyLayoutNodeId: LAYOUT_IDS.layoutDetail,
    sortOrder: 0,
    label: "billing document detail modal",
    body: { label: "billing document detail modal content", config: { anchor: { horizontal: "left", vertical: "top" } } },
    config: {
      title: labels.detail.title,
      size: { width: 960 },
      maxSize: { width: "90vw" },
      mountPolicy: "lazy-keep",
      openActionKey: "view",
      signalRoutes: {
        emits: [{
          routeKey: "billing-document-detail-open-change",
          capabilityId: "openChange",
          scope: "page",
          channel: "state",
          action: "change",
          valueType: "boolean",
          receiver: detailAddress,
        }],
        listens: [{
          routeKey: "billing-document-detail-open",
          capabilityId: "open",
          scope: "page",
          channel: "action",
          action: "activate",
          valueType: "json",
          valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
          receiver: overlayAddress,
        }],
      },
    },
  });

  const settleDialog = buildFormDialog(nodes, {
    key: "overlaySettle",
    sortOrder: 1,
    actionKey: SETTLE_ACTION_KEY,
    formId: PHI_BILLING_FORM_IDS.settlementRecord,
    title: labels.settle.title,
    titleOf: { key: "settle_title_of", fallback: "Record a payment: %1" },
    submitLabel: labels.settle.ok,
    cancelLabel: labels.dialogCancel,
    // Where the invoice asks for a subscription period and Core could not settle it, the payment stands and
    // the dialog says why; otherwise only that it was recorded (FORMS.md, "Form Widget": one template).
    savedMessage: { template: labels.settle.periodRefused, params: ["periodRefusal.error"], otherwise: labels.settle.done },
    tableAddress,
  });
  const writeOffDialog = buildFormDialog(nodes, {
    key: "overlayWriteOff",
    sortOrder: 2,
    actionKey: WRITE_OFF_ACTION_KEY,
    formId: PHI_BILLING_FORM_IDS.writeOff,
    title: labels.writeOff.title,
    titleOf: { key: "write_off_title_of", fallback: "Write off %1" },
    submitLabel: labels.writeOff.ok,
    cancelLabel: labels.dialogCancel,
    savedMessage: { template: labels.writeOff.doneOf, params: ["document.number"], otherwise: labels.writeOff.done },
    tableAddress,
  });
  // Only for a merchant's document with something open, as Core takes them.
  const settleable = { source: "row" as const, valuePath: "settleable", operator: "truthy" as const };

  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta,
    overlays: [detailDialog.overlay, settleDialog.overlay, writeOffDialog.overlay],
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode, ...detailDialog.layouts, ...settleDialog.layouts, ...writeOffDialog.layouts],
    contentWidgets: [
      nodes.widget({
        id: WIDGET_IDS.widgetTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        // The Module's Label Sets, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.tableLabel,
        config: {
          source,
          presentation: {
            layout: { mode: "auto", overflowX: "auto" },
            columns: buildPhiBillingDocumentColumns(documents, [
              { key: "source", fieldKey: "sourceAddonId", title: documents.columns.source, renderer: "code", sizing: { mode: "content" } },
              { key: "reference", fieldKey: "reference", title: documents.columns.reference, sizing: { mode: "content" } },
              buildPhiBillingDocumentMarksColumn(documents),
            ]),
            emptyState: { title: labels.emptyTitle, description: labels.emptyText },
            footer: buildPhiBillingDocumentFooter(documents),
            controlSize: "small",
          },
          features: {
            search: { enabled: true, placeholder: labels.searchPlaceholder, debounceMs: 250 },
            filters: [
              {
                key: "userId",
                type: "select",
                label: labels.filters.person,
                optionsProvider: {
                  providerKey: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.siteMembers,
                  loadMode: "server",
                  search: { enabled: true, minChars: PHI_SITE_MEMBER_SEARCH_MIN_CHARS },
                },
              },
              { key: "issuerKind", type: "select", label: labels.filters.issuerKind, options: option(documents.issuerKinds) },
              { key: "issuer", type: "text", label: labels.filters.issuer },
              { key: "kinds", type: "select", multiple: true, label: documents.filterKind, options: option(documents.kinds) },
              { key: "source", type: "text", label: labels.filters.source },
              {
                key: "period",
                type: "dateRange",
                label: labels.filters.period,
                startKey: "from",
                endKey: "to",
                startPlaceholder: labels.filters.periodStart,
                endPlaceholder: labels.filters.periodEnd,
              },
              { key: "status", type: "select", multiple: true, label: labels.filters.status, options: option(documents.statuses) },
              { key: "paymentState", type: "select", label: labels.filters.payment, options: option(documents.paymentStates) },
            ],
            pagination: { enabled: true, pageSize: 50, pageSizes: [50, 100] },
            sorting: { mode: "none" },
            tools: { mode: "self-contained", reload: true },
            actions: {
              row: [
                { key: "view", label: documents.actions.view, icon: "profile", display: "icon", execution: "signal" },
                ...buildPhiBillingDocumentOpenActions(documents),
                {
                  key: "retry",
                  label: documents.actions.retry,
                  icon: "reload",
                  display: "icon",
                  execution: "provider",
                  confirm: {
                    title: labels.retry.title,
                    description: labels.retry.text,
                    okText: labels.retry.ok,
                    cancelText: labels.confirmCancel,
                  },
                },
                {
                  key: SETTLE_ACTION_KEY,
                  label: documents.actions.settle,
                  icon: "antd:plus-circle-outlined",
                  display: "icon",
                  execution: "signal",
                  visibleWhen: settleable,
                },
                {
                  key: WRITE_OFF_ACTION_KEY,
                  label: documents.actions.writeOff,
                  icon: "stop",
                  display: "icon",
                  mode: "danger",
                  execution: "signal",
                  visibleWhen: settleable,
                },
              ],
            },
          },
          signalRoutes: {
            // One announcement, two listeners: the dialog and the record decide by the `view` key.
            emits: [
              tableActionRoute("billing-documents-table-view-detail", detailAddress),
              tableActionRoute("billing-documents-table-open-detail", overlayAddress),
              ...settleDialog.tableEmits,
              ...writeOffDialog.tableEmits,
            ],
            listens: [{
              routeKey: "billing-documents-table-reload",
              capabilityId: "reload",
              scope: "page",
              channel: "reload",
              action: "activate",
              valueType: "none",
              receiver: tableAddress,
            }],
          },
        },
      }),
      nodes.widget({
        id: WIDGET_IDS.widgetDetail,
        parentLayoutNodeId: LAYOUT_IDS.layoutDetail,
        typeKey: "record",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        flags: PhiCmsFlags.NoTranslate,
        label: "billing document record",
        config: {
          source: { ...source },
          openActionKey: "view",
          presentation: {
            appearance: "grid",
            columns: 2,
            fields: [
              { key: "kind", fieldKey: "kind", label: documents.columns.kind, valueMap: documents.kinds },
              { key: "number", fieldKey: "number", label: documents.columns.number, renderer: "code" },
              { key: "label", fieldKey: "label", label: documents.columns.label, full: true },
              { key: "issuedAt", fieldKey: "issuedAt", label: documents.columns.date, renderer: "datetime" },
              { key: "issuer", fieldKey: "issuerName", label: documents.columns.issuer },
              { key: "issuerKind", fieldKey: "issuerKind", label: labels.filters.issuerKind, valueMap: documents.issuerKinds },
              { key: "source", fieldKey: "sourceAddonId", label: documents.columns.source, renderer: "code" },
              { key: "consumer", fieldKey: "consumerAddonId", label: labels.detail.consumer, renderer: "code" },
              { key: "reference", fieldKey: "reference", label: documents.columns.reference },
              { key: "total", fieldKey: "total", label: documents.columns.total, renderer: "money" },
              { key: "presentment", fieldKey: "presentment", label: documents.columns.totalHint, renderer: "money" },
              {
                key: "status",
                fieldKey: "status",
                label: documents.columns.state,
                renderer: "badge",
                valueMap: documents.statuses,
                tagColorMap: PHI_BILLING_DOCUMENT_COLORS.status,
              },
              {
                key: "paymentState",
                fieldKey: "paymentStatus",
                label: documents.columns.payment,
                renderer: "badge",
                valueMap: documents.paymentStatuses,
                tagColorMap: PHI_BILLING_DOCUMENT_COLORS.payment,
              },
              { key: "dueAt", fieldKey: "dueAt", label: labels.detail.due, renderer: "date" },
              { key: "openAmount", fieldKey: "openAmount", label: labels.detail.open, renderer: "money" },
              { key: "credited", fieldKey: "credited", label: labels.detail.credited, renderer: "money" },
              { key: "settlements", fieldKey: "settlementLines", label: labels.detail.settlements, full: true },
              { key: "writtenOff", fieldKey: "writtenOffLine", label: labels.detail.writtenOff, full: true },
              { key: "reminders", fieldKey: "reminderLines", label: labels.detail.reminders, full: true },
              // Only while Core renders the file: its attempts, the next one and the last error.
              { key: "rendering", fieldKey: "renderingLine", label: labels.detail.rendering, full: true },
              { key: "renderingError", fieldKey: "renderingError", label: labels.detail.renderingError, full: true },
              {
                key: "marks",
                fieldKey: "marks",
                label: documents.columns.marks,
                renderer: "tags",
                valueMap: documents.marks,
                tagColorMap: PHI_BILLING_DOCUMENT_COLORS.marks,
              },
              { key: "voidReason", fieldKey: "voidReason", label: labels.detail.voidReason },
              { key: "correctsNumber", fieldKey: "correctsNumber", label: labels.detail.forInvoice, renderer: "code" },
              { key: "correctionNumbers", fieldKey: "correctionNumbers", label: labels.detail.correctedBy, renderer: "tags" },
              { key: "series", fieldKey: "seriesLabel", label: labels.detail.series },
              { key: "file", fieldKey: "fileLabel", label: labels.detail.file },
              { key: "seller", fieldKey: "seller", label: labels.detail.seller, full: true },
              { key: "buyer", fieldKey: "buyer", label: labels.detail.buyer, full: true },
              { key: "lines", fieldKey: "lines", label: labels.detail.lines, full: true },
              { key: "notes", fieldKey: "notes", label: labels.detail.notes, full: true },
              { key: "paymentId", fieldKey: "paymentId", label: labels.detail.payment, renderer: "code" },
              { key: "subscriptionId", fieldKey: "subscriptionId", label: labels.detail.subscription, renderer: "code" },
              { key: "retainUntil", fieldKey: "retainUntil", label: labels.detail.retain, renderer: "date" },
            ],
          },
          signalRoutes: {
            listens: [{
              routeKey: "billing-document-detail-record-open",
              capabilityId: "recordOpen",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: detailAddress,
            }, {
              routeKey: "billing-document-detail-modal-closed",
              capabilityId: "close",
              scope: "page",
              channel: "state",
              action: "change",
              valueType: "boolean",
              receiver: detailAddress,
            }],
          },
        },
      }),
      ...settleDialog.widgets,
      ...writeOffDialog.widgets,
    ],
  };
}
