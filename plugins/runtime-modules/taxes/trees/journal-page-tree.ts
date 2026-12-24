import type { PhisTaxTransaction } from "@phis/contracts/taxes";

import { PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER } from "../../../../constants/core-data-provider-keys";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import {
  PHI_TAXES_PAGE_PRESET_KEYS,
  PHI_TAXES_PARAM_KEYS,
  PHI_TAXES_RESOURCE_KEYS as RESOURCES,
  PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS,
} from "../ids";
import { PHI_TAXES_STAFF_ACCESS } from "../access";
import { getPhiTaxesJournalPageLabels } from "../labels";
import {
  buildPhiTaxesPageTree,
  createPhiTaxesPageIds,
  loadPhiTaxesWords,
  PHI_TAXES_COLORS,
  phiTaxesPageMeta,
  phiTaxesTableActionRoute,
  phiTaxesTableReloadListen,
} from "./page";

const PRESET_KEY = PHI_TAXES_PAGE_PRESET_KEYS.journal;
const SYNTHETIC_REGION_ID = -604;

const IDS = createPhiTaxesPageIds(PRESET_KEY, ["widgetJournal", "overlayDetail", "layoutDetail", "widgetDetail"]);

/**
 * The Accounting page `Journal` of the Taxes Module, for Admin and Accountant: the Site's tax ledger
 * (`GET .../transactions`), newest first, a page at a time, live unless Test is chosen, filtered by the
 * period posted, the profile and the consuming Add-on. Details opens one transaction
 * (`GET .../transactions/:id`) with its lines and what answers it: a sale's reversals and their
 * reinstatements, a reversal's reinstatement. Nothing is edited here.
 */
export async function buildPhiTaxesJournalPageTree({ page, runtime }: { page: PhiCmsPageNode; runtime: PhiBlockRuntime }): Promise<PhiResolvedCmsPageTree> {
  const [labels, { words, maps }] = await Promise.all([
    getPhiTaxesJournalPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    loadPhiTaxesWords(runtime),
  ]);
  const kinds = {
    sale: labels.kind_sale,
    reversal: labels.kind_reversal,
    reinstatement: labels.kind_reinstatement,
  } satisfies Record<PhisTaxTransaction["kind"], string>;
  const kindColors = {
    sale: "default",
    reversal: "warning",
    reinstatement: "success",
  } as const satisfies Record<PhisTaxTransaction["kind"], string>;
  const source = {
    providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.transactions,
    resourceKey: RESOURCES.transactions,
    // The words the record writes before each related transaction, in the reader's language.
    params: {
      [PHI_TAXES_PARAM_KEYS.reversalText]: labels.kind_reversal,
      [PHI_TAXES_PARAM_KEYS.reinstatementText]: labels.kind_reinstatement,
    },
  };
  const modes = { live: labels.mode_live, test: labels.mode_test };
  const marks = { key: "marks", fieldKey: "marks", renderer: "tags", valueMap: maps.marks, tagColorMap: PHI_TAXES_COLORS.marks } as const;

  return buildPhiTaxesPageTree({
    page,
    runtime,
    presetKey: PRESET_KEY,
    regionId: SYNTHETIC_REGION_ID,
    access: PHI_TAXES_STAFF_ACCESS,
    denied: { widgetId: IDS.widgetJournal, label: labels.page_title, text: words.not_staff },
    pageMeta: phiTaxesPageMeta(labels.page_title, "Journal", labels.page_description,
      "Every recorded sale, reversal and reinstatement of the site's tax, newest first."),
    sections: [{
      id: IDS.widgetJournal,
      typeKey: "table",
      label: labels.table_label,
      config: {
        source,
        presentation: {
          layout: { mode: "auto", overflowX: "auto" },
          columns: [
            { key: "postedAt", fieldKey: "postedAt", title: labels.column_posted, renderer: "datetime", sizing: { mode: "content" } },
            { key: "kind", fieldKey: "kind", title: labels.column_kind, renderer: "badge", valueMap: kinds,
              tagColorMap: kindColors, sizing: { mode: "content" } },
            { key: "reference", fieldKey: "reference", title: words.column_reference, sizing: { mode: "fill", minWidth: 160 } },
            { key: "profile", fieldKey: "profile", title: words.column_profile, renderer: "code", sizing: { mode: "content" } },
            { key: "country", fieldKey: "country", title: labels.column_country, renderer: "code", sizing: { mode: "content" } },
            { key: "jurisdictions", fieldKey: "jurisdictions", title: labels.column_jurisdictions, renderer: "tags", sizing: { mode: "content" } },
            { key: "base", fieldKey: "base", title: labels.column_base, renderer: "money", align: "right", sizing: { mode: "content" } },
            { key: "tax", fieldKey: "tax", title: labels.column_tax, renderer: "money", align: "right", sizing: { mode: "content" } },
            { key: "total", fieldKey: "total", title: labels.column_total, renderer: "money", align: "right", sizing: { mode: "content" } },
            { ...marks, title: words.column_marks, sizing: { mode: "content" } },
          ],
          emptyState: { title: labels.empty_title, description: labels.empty_text },
          footer: { template: labels.footer, values: [{ key: "rows", value: { source: "core", fieldKey: "pageRows" } }] },
          controlSize: "small",
        },
        features: {
          filters: [
            {
              key: "mode",
              type: "select",
              label: labels.filter_mode,
              options: Object.entries(modes).map(([value, label]) => ({ value, label })),
              defaultValue: "live",
            },
            {
              key: "period",
              type: "dateRange",
              label: words.filter_period,
              startKey: "from",
              endKey: "to",
              startPlaceholder: words.filter_period_start,
              endPlaceholder: words.filter_period_end,
            },
            {
              key: "profile",
              type: "select",
              label: words.filter_profile,
              optionsProvider: { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.profiles },
            },
            { key: "addon", type: "select", label: labels.filter_addon, placeholder: labels.filter_addon_placeholder, optionsProvider: PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER },
          ],
          pagination: { enabled: true, pageSize: 50, pageSizes: [50, 100] },
          sorting: { mode: "none" },
          tools: { mode: "self-contained", reload: true },
          actions: {
            row: [{ key: "view", label: words.details, icon: "profile", display: "icon", execution: "signal" }],
          },
        },
        signalRoutes: {
          // One announcement, two listeners: the dialog and the record decide by the `view` key.
          emits: [
            phiTaxesTableActionRoute("taxes-journal-view-detail", IDS.widgetDetail),
            phiTaxesTableActionRoute("taxes-journal-open-detail", IDS.overlayDetail),
          ],
          listens: [phiTaxesTableReloadListen("taxes-journal-reload", IDS.widgetJournal)],
        },
      },
    }],
    recordDialogs: [{
      key: "taxes-transaction-detail",
      overlayId: IDS.overlayDetail,
      layoutId: IDS.layoutDetail,
      widgetId: IDS.widgetDetail,
      title: labels.detail_title,
      label: "tax transaction detail",
      openActionKey: "view",
      source,
      fields: [
        { key: "kind", fieldKey: "kind", label: labels.column_kind, valueMap: kinds },
        { key: "mode", fieldKey: "mode", label: labels.detail_mode, valueMap: modes },
        { key: "reference", fieldKey: "reference", label: words.column_reference, full: true },
        { key: "postedAt", fieldKey: "postedAt", label: labels.column_posted, renderer: "datetime" },
        { key: "createdAt", fieldKey: "createdAt", label: labels.detail_recorded, renderer: "datetime" },
        { key: "profile", fieldKey: "profile", label: words.column_profile, renderer: "code" },
        { key: "providerKey", fieldKey: "providerKey", label: labels.detail_engine, renderer: "code" },
        { key: "base", fieldKey: "base", label: labels.column_base, renderer: "money" },
        { key: "tax", fieldKey: "tax", label: labels.column_tax, renderer: "money" },
        { key: "total", fieldKey: "total", label: labels.column_total, renderer: "money" },
        { ...marks, label: words.column_marks },
        { key: "lines", fieldKey: "lines", label: labels.detail_lines, full: true },
        { key: "reversals", fieldKey: "reversals", label: labels.detail_reversals, full: true },
        { key: "seller", fieldKey: "seller", label: labels.detail_seller },
        { key: "customer", fieldKey: "customer", label: labels.detail_customer },
        { key: "taxIdCheck", fieldKey: "taxIdCheck", label: labels.detail_tax_id },
        { key: "evidence", fieldKey: "evidence", label: labels.detail_evidence },
        { key: "paymentId", fieldKey: "paymentId", label: labels.detail_payment, renderer: "code" },
        { key: "refundId", fieldKey: "refundId", label: labels.detail_refund, renderer: "code" },
        { key: "reversesId", fieldKey: "reversesId", label: labels.detail_reverses, renderer: "code" },
      ],
    }],
  });
}
