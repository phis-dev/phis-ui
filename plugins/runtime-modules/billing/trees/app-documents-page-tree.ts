import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import {
  PHI_BILLING_DOCUMENT_RESOURCE_KEYS,
  PHI_BILLING_PAGE_PRESET_KEYS,
  PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_BILLING_RUNTIME_MODULE_ID,
} from "../ids";
import { getPhiBillingAppDocumentsPageLabels, getPhiBillingDocumentLabels } from "../labels";
import {
  buildPhiBillingDocumentColumns,
  buildPhiBillingDocumentDeliveryColumn,
  buildPhiBillingDocumentFooter,
  buildPhiBillingDocumentOpenActions,
  buildPhiBillingDocumentParams,
} from "./document-table";

const SYNTHETIC_REGION_ID = -585;

const PRESET = {
  domain: "page",
  ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
  presetKey: PHI_BILLING_PAGE_PRESET_KEYS.appDocuments,
} as const;

const WIDGET_IDS = createPhiPresetCmsInstanceIdMap(PRESET, ["widgetTable", "widgetDetail"]);
const OVERLAY_IDS = createPhiPresetCmsInstanceIdMap(PRESET, ["overlayDetail"]);
const LAYOUT_IDS = createPhiPresetCmsInstanceIdMap(PRESET, ["layoutDetail"]);

/** The row action that opens an open document's detail: how to pay it. */
const DETAIL_ACTION_KEY = "details";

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

/** How many years back the Year filter offers: as long as Core keeps a document. */
const YEARS_OFFERED = 11;

/**
 * The App page `Invoices and receipts` of the Billing Module, for every signed-in member: their own
 * documents of every issuer and source, newest first (`GET /api/site/account/billing-documents`), with
 * Open and Download through Core's signed address. Core answers each person what is theirs and nobody
 * else's, a detached document never.
 *
 * Each row says how far it is paid -- paid, partially paid with what is still open, overdue past its due
 * date, written off -- its due date and what credit notes took off. Where Core answers a `payPath` (an open
 * document whose issuer takes payment online), "Pay online" leads there, in a tab of its own: the route
 * starts a checkout, and a link the Site's router took in place would be fetched ahead and twice.
 *
 * A document with something open (a merchant's invoice or reminder) has "How to pay": a dialog
 * (`nodes.dialog`) whose record reads the one document with its content
 * (`GET /api/site/account/billing-documents/{id}`) -- the due date, IBAN, BIC, the reference as printed and
 * the payment code's payload as text, and its lines and totals. The code itself is drawn in the document's
 * file, which Open shows; the list answers no content.
 */
export async function buildPhiBillingAppDocumentsPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const translator = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [labels, documents] = await Promise.all([
    getPhiBillingAppDocumentsPageLabels(translator),
    getPhiBillingDocumentLabels(translator),
  ]);
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: SYNTHETIC_REGION_ID });
  const tableAddress = createPhiSignalAddress("cms", WIDGET_IDS.widgetTable);
  const detailAddress = createPhiSignalAddress("cms", WIDGET_IDS.widgetDetail);
  const overlayAddress = createPhiSignalAddress("cms", OVERLAY_IDS.overlayDetail);
  const source = {
    providerKey: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.documents,
    resourceKey: PHI_BILLING_DOCUMENT_RESOURCE_KEYS.own,
    params: buildPhiBillingDocumentParams(documents),
  };
  const detailDialog = nodes.dialog({
    id: OVERLAY_IDS.overlayDetail,
    bodyLayoutNodeId: LAYOUT_IDS.layoutDetail,
    sortOrder: 0,
    label: "billing document payment detail modal",
    body: { label: "billing document payment detail modal content", config: { anchor: { horizontal: "left", vertical: "top" } } },
    config: {
      title: labels.detail.title,
      size: { width: 720 },
      maxSize: { width: "90vw" },
      // Each opening reads the document anew: what is open changes with every payment.
      mountPolicy: "remount",
      openActionKey: DETAIL_ACTION_KEY,
      signalRoutes: {
        listens: [{
          routeKey: "billing-app-document-detail-open",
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
  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: YEARS_OFFERED }, (_, index) => String(thisYear - index));
  return {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta: {
      title: { msgId: 0, source: "Invoices and receipts", value: labels.pageTitle },
      description: {
        msgId: 0,
        source: "Your invoices, receipts and other billing documents, from every seller of this site.",
        value: labels.pageDescription,
      },
    },
    overlays: [detailDialog.overlay],
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode, ...detailDialog.layouts],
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
            columns: buildPhiBillingDocumentColumns(documents, [{
              key: "credited",
              fieldKey: "credited",
              title: documents.columns.credited,
              renderer: "money",
              align: "right",
              sizing: { mode: "content" },
            },
            // How it reaches the person: by email, or by post, and whether it went out.
            buildPhiBillingDocumentDeliveryColumn(documents)]),
            emptyState: { title: labels.emptyTitle, description: labels.emptyText },
            footer: buildPhiBillingDocumentFooter(documents),
            controlSize: "small",
          },
          features: {
            filters: [
              {
                key: "kinds",
                type: "select",
                multiple: true,
                label: documents.filterKind,
                options: Object.entries(documents.kinds).map(([value, label]) => ({ value, label })),
                // The person comes for the invoices; the other kinds are one clear of the choice away.
                defaultValue: ["invoice"],
              },
              {
                key: "year",
                type: "select",
                label: documents.filterYear,
                options: years.map((year) => ({ value: year, label: year })),
              },
            ],
            pagination: { enabled: true, pageSize: 50, pageSizes: [50, 100] },
            sorting: { mode: "none" },
            tools: { mode: "self-contained", reload: true },
            actions: {
              row: [
                ...buildPhiBillingDocumentOpenActions(documents),
                {
                  key: DETAIL_ACTION_KEY,
                  label: labels.detail.action,
                  icon: "profile",
                  display: "icon",
                  execution: "signal",
                  // Something open: a merchant's invoice or reminder that is still to be paid.
                  visibleWhen: { source: "row", valuePath: "openAmount", operator: "truthy" },
                },
                {
                  key: "pay",
                  label: documents.actions.pay,
                  icon: "antd:shopping-cart",
                  display: "icon-label",
                  mode: "primary",
                  execution: "link",
                  hrefPath: "payPath",
                  newTab: true,
                  visibleWhen: { source: "row", valuePath: "payPath", operator: "truthy" },
                },
              ],
            },
          },
          signalRoutes: {
            // One announcement, two listeners: the dialog and its record decide by the action's key.
            emits: [
              tableActionRoute("billing-app-documents-detail-record", detailAddress),
              tableActionRoute("billing-app-documents-detail-open", overlayAddress),
            ],
            listens: [{
              routeKey: "billing-app-documents-reload",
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
        // The Module's Label Sets, translated already.
        flags: PhiCmsFlags.NoTranslate,
        label: "billing document payment detail",
        config: {
          source: { ...source },
          openActionKey: DETAIL_ACTION_KEY,
          presentation: {
            appearance: "grid",
            columns: 2,
            fields: [
              { key: "number", fieldKey: "number", label: documents.columns.number, renderer: "code" },
              { key: "issuedAt", fieldKey: "issuedAt", label: documents.columns.date, renderer: "date" },
              { key: "label", fieldKey: "label", label: documents.columns.label, full: true },
              { key: "issuer", fieldKey: "issuerName", label: documents.columns.issuer },
              { key: "dueAt", fieldKey: "dueAt", label: labels.detail.due, renderer: "date" },
              { key: "openAmount", fieldKey: "openAmount", label: labels.detail.open, renderer: "money" },
              { key: "total", fieldKey: "total", label: labels.detail.total, renderer: "money" },
              { key: "iban", fieldKey: "iban", label: labels.detail.iban, renderer: "code" },
              { key: "bic", fieldKey: "bic", label: labels.detail.bic, renderer: "code" },
              { key: "reference", fieldKey: "paymentReference", label: labels.detail.reference, renderer: "code", full: true },
              // The QR code's content as text; the code itself is printed in the document's file.
              { key: "paymentCode", fieldKey: "paymentCode", label: labels.detail.paymentCode, renderer: "code", full: true },
              { key: "lines", fieldKey: "lines", label: labels.detail.lines, full: true },
              { key: "net", fieldKey: "net", label: labels.detail.net, renderer: "money" },
              { key: "taxes", fieldKey: "taxLines", label: labels.detail.taxes, full: true },
            ],
          },
          signalRoutes: {
            listens: [{
              routeKey: "billing-app-document-detail-record-open",
              capabilityId: "recordOpen",
              scope: "page",
              channel: "action",
              action: "activate",
              valueType: "json",
              valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction,
              receiver: detailAddress,
            }],
          },
        },
      }),
      ...detailDialog.widgets,
    ],
  };
}
