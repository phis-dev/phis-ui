import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { canPhiViewerAccess } from "../../../../types/access";
import {
  PHI_BILLING_DOCUMENT_RESOURCE_KEYS,
  PHI_BILLING_PAGE_PRESET_KEYS,
  PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_BILLING_RUNTIME_MODULE_ID,
} from "../ids";
import { PHI_BILLING_STAFF_ACCESS } from "../access";
import { getPhiBillingDocumentLabels, getPhiBillingToPrintPageLabels } from "../labels";
import {
  buildPhiBillingDocumentColumns,
  buildPhiBillingDocumentDeliveryActions,
  buildPhiBillingDocumentFooter,
  buildPhiBillingDocumentOpenActions,
  buildPhiBillingDocumentParams,
} from "./document-table";

const SYNTHETIC_REGION_ID = -589;

const PRESET = {
  domain: "page",
  ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
  presetKey: PHI_BILLING_PAGE_PRESET_KEYS.accountingToPrint,
} as const;

const WIDGET_IDS = createPhiPresetCmsInstanceIdMap(PRESET, ["widgetTable"]);

/**
 * The Accounting page `To print` of the Billing Module, for Admin and Accountant: the available invoices,
 * credit notes and reminders going out by post that have not gone out yet
 * (`GET /api/site/accounting/billing-documents/to-print`), oldest first (owner, 2026-12-07: printed from the
 * browser). Open shows the PDF in a tab of its own, where the browser prints it; Mark as sent says it went
 * out (`POST .../billing-documents/{id}/delivery`, `sent`), and it leaves the list. One that should go by
 * email after all is sent by Core instead.
 */
export async function buildPhiBillingAccountingToPrintPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const translator = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [labels, documents] = await Promise.all([
    getPhiBillingToPrintPageLabels(translator),
    getPhiBillingDocumentLabels(translator),
  ]);
  const nodes = createPhiCmsPresetNodes(page);
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: SYNTHETIC_REGION_ID });
  const pageMeta = {
    title: { msgId: 0, source: "To print", value: labels.pageTitle },
    description: {
      msgId: 0,
      source: "Invoices, credit notes and reminders going out by post, oldest first. Open each one, print it from the browser, post it and mark it as sent.",
      value: labels.pageDescription,
    },
  };
  const frame = {
    page: nodes.page({ pageType: PhiCmsPageType.Standard }),
    pageMeta,
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode],
    overlays: [],
  };
  if (!canPhiViewerAccess(runtime.viewer, PHI_BILLING_STAFF_ACCESS)) {
    return {
      ...frame,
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

  return {
    ...frame,
    contentWidgets: [nodes.widget({
      id: WIDGET_IDS.widgetTable,
      parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
      typeKey: "table",
      slotIndex: PHI_CMS_DEFAULT_SLOT_INDEX,
      sortOrder: 0,
      // The Module's Label Sets, translated already.
      flags: PhiCmsFlags.NoTranslate,
      label: labels.tableLabel,
      config: {
        source: {
          providerKey: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.documents,
          resourceKey: PHI_BILLING_DOCUMENT_RESOURCE_KEYS.toPrint,
          params: buildPhiBillingDocumentParams(documents),
        },
        presentation: {
          layout: { mode: "auto", overflowX: "auto" },
          columns: buildPhiBillingDocumentColumns(documents),
          emptyState: { title: labels.emptyTitle, description: labels.emptyText },
          footer: buildPhiBillingDocumentFooter(documents),
          controlSize: "small",
        },
        features: {
          pagination: { enabled: true, pageSize: 50, pageSizes: [50, 100] },
          sorting: { mode: "none" },
          tools: { mode: "self-contained", reload: true },
          actions: {
            row: [...buildPhiBillingDocumentOpenActions(documents), ...buildPhiBillingDocumentDeliveryActions(documents)],
          },
        },
      },
    })],
  };
}
