import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { createPhiSignalAddress } from "../../../../types/signals";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { canPhiViewerAccess } from "../../../../types/access";
import {
  PHI_BILLING_DOCUMENT_PARAM_KEYS,
  PHI_BILLING_DOCUMENT_RESOURCE_KEYS,
  PHI_BILLING_FORM_IDS,
  PHI_BILLING_PAGE_PRESET_KEYS,
  PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_BILLING_RUNTIME_MODULE_ID,
} from "../ids";
import { PHI_BILLING_STAFF_ACCESS } from "../access";
import { getPhiBillingAccountingDocumentsPageLabels, getPhiBillingDocumentLabels, getPhiBillingDunningPageLabels } from "../labels";
import {
  buildPhiBillingDocumentFooter,
  buildPhiBillingDocumentMarksColumn,
  buildPhiBillingDocumentOpenActions,
  buildPhiBillingDocumentParams,
  PHI_BILLING_DOCUMENT_COLORS,
} from "./document-table";
import { buildPhiBillingDocumentFormDialog } from "./document-dialogs";

const SYNTHETIC_REGION_ID = -588;

const PRESET = {
  domain: "page",
  ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
  presetKey: PHI_BILLING_PAGE_PRESET_KEYS.accountingDunning,
} as const;

const WIDGET_IDS = createPhiPresetCmsInstanceIdMap(PRESET, ["widgetHint", "widgetTable"]);

const SETTLE_ACTION_KEY = "settle";
const WRITE_OFF_ACTION_KEY = "writeOff";

const NEXT_COLORS = { "not-due": "default", "not-sent": "warning", pending: "processing", remind: "warning", end: "error" } as const;
const LEVEL_COLORS = { 1: "default", 2: "warning", 3: "error" } as const;

/**
 * The Accounting page `Dunning` of the Billing Module, for Admin and Accountant: the Site's merchant
 * invoices still open past their due date (`GET /api/site/accounting/dunning`), longest overdue first --
 * each with the highest level reminded of so far (of every issuer), its reminders and what Core does next.
 * Switched to Ended, the list is the invoices whose final reminder passed (`DunningEnded`): Core reminds of
 * them no more, and they are to be handled.
 *
 * What there is to do with them is what Accounting can do with any document: Record a payment and Write
 * off open the same Form dialogs as on Documents. A credit note is the issuing Add-on's and collection is
 * handed over outside the Site, so the Page only says so (owner, 2026-12-07: no new logic without a route).
 */
export async function buildPhiBillingAccountingDunningPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const translator = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [labels, documents, documentsPage] = await Promise.all([
    getPhiBillingDunningPageLabels(translator),
    getPhiBillingDocumentLabels(translator),
    getPhiBillingAccountingDocumentsPageLabels(translator),
  ]);
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: SYNTHETIC_REGION_ID });
  const pageMeta = {
    title: { msgId: 0, source: "Dunning", value: labels.pageTitle },
    description: {
      msgId: 0,
      source: "Open invoices past their due date, which Core reminds of level by level.",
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
  const settleDialog = buildPhiBillingDocumentFormDialog(nodes, PRESET, {
    key: "overlaySettle",
    routePrefix: "billing-dunning-table",
    sortOrder: 0,
    actionKey: SETTLE_ACTION_KEY,
    formId: PHI_BILLING_FORM_IDS.settlementRecord,
    title: documentsPage.settle.title,
    titleOf: { key: "settle_title_of", fallback: "Record a payment: %1" },
    submitLabel: documentsPage.settle.ok,
    cancelLabel: documentsPage.dialogCancel,
    savedMessage: { template: documentsPage.settle.periodRefused, params: ["periodRefusal.error"], otherwise: documentsPage.settle.done },
    tableAddress,
  });
  const writeOffDialog = buildPhiBillingDocumentFormDialog(nodes, PRESET, {
    key: "overlayWriteOff",
    routePrefix: "billing-dunning-table",
    sortOrder: 1,
    actionKey: WRITE_OFF_ACTION_KEY,
    formId: PHI_BILLING_FORM_IDS.writeOff,
    title: documentsPage.writeOff.title,
    titleOf: { key: "write_off_title_of", fallback: "Write off %1" },
    submitLabel: documentsPage.writeOff.ok,
    cancelLabel: documentsPage.dialogCancel,
    savedMessage: { template: documentsPage.writeOff.doneOf, params: ["document.number"], otherwise: documentsPage.writeOff.done },
    tableAddress,
  });
  const settleable = { source: "row" as const, valuePath: "settleable", operator: "truthy" as const };

  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta,
    overlays: [settleDialog.overlay, writeOffDialog.overlay],
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode, ...settleDialog.layouts, ...writeOffDialog.layouts],
    contentWidgets: [
      nodes.widget({
        id: WIDGET_IDS.widgetHint,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "simple-text",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 0,
        label: labels.pageTitle,
        flags: PhiCmsFlags.NoTranslate,
        config: { text: labels.hint, tone: "secondary" },
      }),
      nodes.widget({
        id: WIDGET_IDS.widgetTable,
        parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
        typeKey: "table",
        slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
        sortOrder: 1,
        // The Module's Label Sets, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: labels.tableLabel,
        config: {
          source: {
            providerKey: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.documents,
            resourceKey: PHI_BILLING_DOCUMENT_RESOURCE_KEYS.dunning,
            params: {
              ...buildPhiBillingDocumentParams(documents),
              [PHI_BILLING_DOCUMENT_PARAM_KEYS.levelTexts]: labels.levels,
              [PHI_BILLING_DOCUMENT_PARAM_KEYS.nextAtText]: labels.nextAt,
            },
          },
          presentation: {
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "dueAt", fieldKey: "dueAt", title: documents.columns.due, renderer: "date", sizing: { mode: "content" } },
              { key: "number", fieldKey: "number", title: documents.columns.number, renderer: "code", sizing: { mode: "content" } },
              { key: "label", fieldKey: "label", title: documents.columns.label, sizing: { mode: "fill", minWidth: 200 } },
              { key: "issuer", fieldKey: "issuerName", title: documents.columns.issuer, sizing: { mode: "content" } },
              {
                key: "total",
                fieldKey: "total",
                title: documents.columns.total,
                renderer: "money",
                align: "right",
                sizing: { mode: "content" },
              },
              {
                key: "paymentState",
                fieldKey: "paymentStatus",
                title: documents.columns.payment,
                renderer: "badge",
                valueMap: documents.paymentStatuses,
                tagColorMap: PHI_BILLING_DOCUMENT_COLORS.payment,
                secondary: { fieldKey: "openLabel" },
                sizing: { mode: "content" },
              },
              {
                key: "level",
                fieldKey: "level",
                title: labels.columns.level,
                renderer: "badge",
                valueMap: labels.levels,
                tagColorMap: LEVEL_COLORS,
                emptyText: labels.levelNone,
                sizing: { mode: "content" },
              },
              { key: "reminders", fieldKey: "reminderNumbers", title: labels.columns.reminders, renderer: "tags", sizing: { mode: "content" } },
              {
                key: "next",
                fieldKey: "next",
                title: labels.columns.next,
                renderer: "badge",
                valueMap: labels.next,
                tagColorMap: NEXT_COLORS,
                secondary: { fieldKey: "nextLine" },
                sizing: { mode: "content" },
              },
              buildPhiBillingDocumentMarksColumn(documents),
            ],
            emptyState: { title: labels.emptyTitle, description: labels.emptyText },
            footer: buildPhiBillingDocumentFooter(documents),
            controlSize: "small",
          },
          features: {
            filters: [{ key: "ended", type: "boolean", control: "switch", label: labels.filterEnded, defaultValue: false }],
            pagination: { enabled: true, pageSize: 50, pageSizes: [50, 100] },
            sorting: { mode: "none" },
            tools: { mode: "self-contained", reload: true },
            actions: {
              row: [
                ...buildPhiBillingDocumentOpenActions(documents),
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
            emits: [...settleDialog.tableEmits, ...writeOffDialog.tableEmits],
            listens: [{
              routeKey: "billing-dunning-table-reload",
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
      ...settleDialog.widgets,
      ...writeOffDialog.widgets,
    ],
  };
}
