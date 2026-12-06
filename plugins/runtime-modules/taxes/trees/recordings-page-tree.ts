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
import { getPhiTaxesRecordingsPageLabels } from "../labels";
import {
  buildPhiTaxesPageTree,
  createPhiTaxesPageIds,
  loadPhiTaxesWords,
  phiTaxesPageMeta,
  phiTaxesTableReloadListen,
} from "./page";

const PRESET_KEY = PHI_TAXES_PAGE_PRESET_KEYS.recordings;
const SYNTHETIC_REGION_ID = -606;

const IDS = createPhiTaxesPageIds(PRESET_KEY, ["widgetRecordings"]);

/**
 * The Accounting page `Failed recordings` of the Taxes Module, for Admin and Accountant: the tax Core
 * records for payments whose tax was stated (`GET .../recordings`), the failed ones unless another state
 * is chosen, a page at a time. Retry (row, asks first, `POST .../recordings/:paymentId/retry`) starts the
 * capture's or the refund's recording again from its first attempt.
 */
export async function buildPhiTaxesRecordingsPageTree({ page, runtime }: { page: PhiCmsPageNode; runtime: PhiBlockRuntime }): Promise<PhiResolvedCmsPageTree> {
  const [labels, { words }] = await Promise.all([
    getPhiTaxesRecordingsPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    loadPhiTaxesWords(runtime),
  ]);
  const states = { failed: labels.state_failed, pending: labels.state_pending, done: labels.state_done };

  return buildPhiTaxesPageTree({
    page,
    runtime,
    presetKey: PRESET_KEY,
    regionId: SYNTHETIC_REGION_ID,
    access: PHI_TAXES_STAFF_ACCESS,
    denied: { widgetId: IDS.widgetRecordings, label: labels.page_title, text: words.not_staff },
    pageMeta: phiTaxesPageMeta(labels.page_title, "Failed recordings", labels.page_description,
      "The tax Core records for payments whose tax was stated: the captures and refunds whose recording failed, and the others."),
    sections: [{
      id: IDS.widgetRecordings,
      typeKey: "table",
      label: labels.table_label,
      config: {
        source: {
          providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.recordings,
          resourceKey: RESOURCES.recordings,
          params: { [PHI_TAXES_PARAM_KEYS.retriedText]: labels.retried },
        },
        presentation: {
          layout: { mode: "auto", overflowX: "auto" },
          columns: [
            { key: "factAt", fieldKey: "factAt", title: labels.column_fact, renderer: "datetime", sizing: { mode: "content" } },
            { key: "paymentId", fieldKey: "paymentId", title: labels.column_payment, renderer: "code", sizing: { mode: "content" } },
            // A refund's id, or the capture's word where the recording is the capture's.
            { key: "refund", fieldKey: "refund", title: labels.column_refund, valueMap: { "": labels.capture }, sizing: { mode: "content" } },
            { key: "consumerAddonId", fieldKey: "consumerAddonId", title: labels.column_consumer, renderer: "code", sizing: { mode: "content" } },
            { key: "reference", fieldKey: "reference", title: words.column_reference, sizing: { mode: "content" } },
            {
              key: "state",
              fieldKey: "state",
              title: labels.column_state,
              renderer: "badge",
              valueMap: states,
              tagColorMap: { failed: "error", pending: "processing", done: "success" },
              sizing: { mode: "content" },
            },
            { key: "attempts", fieldKey: "attempts", title: labels.column_attempts, align: "right", sizing: { mode: "content" } },
            { key: "lastError", fieldKey: "lastError", title: labels.column_error, sizing: { mode: "fill", minWidth: 200 } },
            { key: "nextAttemptAt", fieldKey: "nextAttemptAt", title: labels.column_next, renderer: "datetime", sizing: { mode: "content" } },
          ],
          emptyState: { title: labels.empty_title, description: labels.empty_text },
          footer: { template: labels.footer, values: [{ key: "rows", value: { source: "core", fieldKey: "pageRows" } }] },
          controlSize: "small",
        },
        features: {
          filters: [{
            key: "state",
            type: "select",
            label: labels.filter_state,
            options: Object.entries(states).map(([value, label]) => ({ value, label })),
            defaultValue: "failed",
          }],
          pagination: { enabled: true, pageSize: 50, pageSizes: [50, 100] },
          sorting: { mode: "none" },
          tools: { mode: "self-contained", reload: true },
          actions: {
            row: [{
              key: "retry",
              label: labels.action_retry,
              icon: "reload",
              display: "icon",
              execution: "provider",
              confirm: { title: labels.retry_title, description: labels.retry_text, okText: labels.retry_ok, cancelText: words.confirm_cancel },
            }],
          },
        },
        signalRoutes: { listens: [phiTaxesTableReloadListen("taxes-recordings-reload", IDS.widgetRecordings)] },
      },
    }],
  });
}
