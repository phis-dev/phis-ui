import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import {
  PHI_TAXES_PAGE_PRESET_KEYS,
  PHI_TAXES_RESOURCE_KEYS as RESOURCES,
  PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS,
} from "../ids";
import { PHI_TAXES_STAFF_ACCESS } from "../access";
import { getPhiTaxesReportPageLabels } from "../labels";
import {
  buildPhiTaxesPageTree,
  createPhiTaxesPageIds,
  loadPhiTaxesWords,
  PHI_TAXES_COLORS,
  phiTaxesPageMeta,
  phiTaxesTableReloadListen,
} from "./page";

const PRESET_KEY = PHI_TAXES_PAGE_PRESET_KEYS.report;
const SYNTHETIC_REGION_ID = -605;

const IDS = createPhiTaxesPageIds(PRESET_KEY, ["widgetReport"]);

/**
 * The Accounting page `Report` of the Taxes Module, for Admin and Accountant: the tax report of a period
 * (`GET .../report`) -- this month unless another is chosen -- per profile, jurisdiction, rate, currency
 * and taxability the sales, reversals and net, each base net of tax with its tax below it, in the
 * currency of the sale; the `not-registered` rows are what was not collected. Download CSV fetches the same
 * period and profile as Core's CSV.
 */
export async function buildPhiTaxesReportPageTree({ page, runtime }: { page: PhiCmsPageNode; runtime: PhiBlockRuntime }): Promise<PhiResolvedCmsPageTree> {
  const [labels, { words, maps }] = await Promise.all([
    getPhiTaxesReportPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    loadPhiTaxesWords(runtime),
  ]);
  const amount = (key: string, title: string, description?: string) => ({
    key,
    fieldKey: `${key}Base`,
    title,
    ...(description ? { description } : {}),
    renderer: "money",
    align: "right",
    secondary: { fieldKey: `${key}Tax`, renderer: "money" },
    sizing: { mode: "content" },
  });

  return buildPhiTaxesPageTree({
    page,
    runtime,
    presetKey: PRESET_KEY,
    regionId: SYNTHETIC_REGION_ID,
    access: PHI_TAXES_STAFF_ACCESS,
    denied: { widgetId: IDS.widgetReport, label: labels.page_title, text: words.not_staff },
    pageMeta: phiTaxesPageMeta(labels.page_title, "Report", labels.page_description,
      "Per profile, jurisdiction, rate and currency the sales, reversals and net of a period, in the currency of the sale."),
    sections: [{
      id: IDS.widgetReport,
      typeKey: "table",
      label: labels.table_label,
      config: {
        source: { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.report, resourceKey: RESOURCES.report },
        presentation: {
          layout: { mode: "auto", overflowX: "auto" },
          columns: [
            { key: "profile", fieldKey: "profile", title: words.column_profile, renderer: "code", sizing: { mode: "content" } },
            { key: "jurisdiction", fieldKey: "jurisdiction", title: words.column_jurisdiction, renderer: "code", sizing: { mode: "content" } },
            {
              key: "taxability",
              fieldKey: "taxability",
              title: words.column_taxability,
              renderer: "badge",
              valueMap: maps.taxabilities,
              tagColorMap: PHI_TAXES_COLORS.taxability,
              sizing: { mode: "content" },
            },
            { key: "rate", fieldKey: "rate", title: words.column_rate, description: words.column_rate_hint, align: "right", sizing: { mode: "content" } },
            { key: "currency", fieldKey: "currency", title: labels.column_currency, renderer: "code", sizing: { mode: "content" } },
            amount("sales", labels.column_sales, labels.column_sales_hint),
            amount("reversals", labels.column_reversals),
            amount("net", labels.column_net),
            { key: "lines", fieldKey: "lines", title: labels.column_lines, align: "right", sizing: { mode: "content" } },
          ],
          emptyState: { title: labels.empty_title, description: labels.empty_text },
          footer: { template: labels.footer, values: [{ key: "rows", value: { source: "core", fieldKey: "totalRows" } }] },
          controlSize: "small",
        },
        features: {
          filters: [
            {
              key: "period",
              type: "dateRange",
              label: words.filter_period,
              description: labels.filter_period_hint,
              startKey: "from",
              endKey: "to",
              startPlaceholder: words.filter_period_start,
              endPlaceholder: words.filter_period_end,
            },
            { key: "profile", type: "select", label: words.filter_profile, optionsProvider: { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.profiles } },
          ],
          pagination: { enabled: false },
          sorting: { mode: "none" },
          tools: { mode: "self-contained", reload: true },
          actions: {
            toolbar: [{ key: "csv", label: labels.action_csv, icon: "download", display: "icon-label", execution: "provider" }],
          },
        },
        signalRoutes: { listens: [phiTaxesTableReloadListen("taxes-report-reload", IDS.widgetReport)] },
      },
    }],
  });
}
