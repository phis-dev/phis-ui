import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import {
  PHI_TAXES_FORM_IDS,
  PHI_TAXES_PAGE_PRESET_KEYS,
  PHI_TAXES_PARAM_KEYS,
  PHI_TAXES_RESOURCE_KEYS as RESOURCES,
  PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS,
} from "../ids";
import { PHI_TAXES_STAFF_ACCESS } from "../access";
import { getPhiTaxesSourcesPageLabels } from "../labels";
import {
  buildPhiTaxesPageTree,
  createPhiTaxesPageIds,
  loadPhiTaxesWords,
  PHI_TAXES_COLORS,
  phiTaxesFormDialog,
  phiTaxesPageMeta,
  phiTaxesTableActionRoute,
  phiTaxesTableReloadListen,
} from "./page";

const PRESET_KEY = PHI_TAXES_PAGE_PRESET_KEYS.sources;
const SYNTHETIC_REGION_ID = -603;

const IDS = createPhiTaxesPageIds(PRESET_KEY, [
  "widgetSources",
  "widgetPresets",
  "overlayPreview",
  "layoutPreview",
  "widgetPreview",
  "overlayImport",
  "overlayImportForm",
]);

/**
 * The Accounting page `Sources` of the Taxes Module, for Admin and Accountant.
 *
 * - Rate sources (`GET .../sources`): in the order they are asked -- an Accountant reads it here, the
 *   Admin changes it under Settings -- with what each covers, its presets and whether it looks ahead or is
 *   billed per request; the schedule under them. Check now (`POST .../sources/sync`) asks first, warns that
 *   a billed source charges for it, and says what the run found, or that the sources were asked less than
 *   10 minutes ago (`429`).
 * - Presets: what the sources offer. Rows (`GET .../sources/:key/presets/:preset`) shows a preset's rows as
 *   its source answers them now, nothing written; Import opens a Form on the preset for the rates profile,
 *   the day and whether the rows follow the sources, and Core writes all its rows or none.
 */
export async function buildPhiTaxesSourcesPageTree({ page, runtime }: { page: PhiCmsPageNode; runtime: PhiBlockRuntime }): Promise<PhiResolvedCmsPageTree> {
  const [labels, { words, maps }] = await Promise.all([
    getPhiTaxesSourcesPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    loadPhiTaxesWords(runtime),
  ]);
  const sources = {
    providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.sources,
    resourceKey: RESOURCES.sources,
    params: {
      [PHI_TAXES_PARAM_KEYS.syncResultText]: labels.sync_result,
      [PHI_TAXES_PARAM_KEYS.rateLimitedText]: labels.sync_rate_limited,
      [PHI_TAXES_PARAM_KEYS.everyDaysText]: labels.every_days,
      [PHI_TAXES_PARAM_KEYS.neverAskedText]: labels.never_asked,
    },
  };
  const presets = { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.sources, resourceKey: RESOURCES.presets };

  return buildPhiTaxesPageTree({
    page,
    runtime,
    presetKey: PRESET_KEY,
    regionId: SYNTHETIC_REGION_ID,
    access: PHI_TAXES_STAFF_ACCESS,
    denied: { widgetId: IDS.widgetSources, label: labels.page_title, text: words.not_staff },
    pageMeta: phiTaxesPageMeta(labels.page_title, "Sources", labels.page_description,
      "The rate sources in the order they are asked, what they cover, and the presets they offer."),
    sections: [
      {
        id: IDS.widgetSources,
        typeKey: "table",
        label: labels.sources_title,
        config: {
          source: sources,
          presentation: {
            title: labels.sources_title,
            description: labels.sources_description,
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "position", fieldKey: "position", title: labels.column_position, align: "right", sizing: { mode: "content" } },
              { key: "key", fieldKey: "key", title: labels.column_source, renderer: "code", sizing: { mode: "content" } },
              { key: "providerAddonId", fieldKey: "providerAddonId", title: labels.column_addon, renderer: "code", sizing: { mode: "content" } },
              { key: "countries", fieldKey: "countries", title: labels.column_countries, renderer: "tags", sizing: { mode: "fill", minWidth: 160 } },
              { key: "presets", fieldKey: "presets", title: labels.column_presets, renderer: "tags", sizing: { mode: "content" } },
              {
                key: "marks",
                fieldKey: "marks",
                title: words.column_marks,
                renderer: "tags",
                valueMap: maps.marks,
                tagColorMap: PHI_TAXES_COLORS.marks,
                sizing: { mode: "content" },
              },
              { key: "probedAt", fieldKey: "probedAt", title: labels.column_probed, renderer: "datetime", sizing: { mode: "content" } },
            ],
            emptyState: { title: labels.sources_empty_title, description: labels.sources_empty_text },
            footer: {
              template: labels.sources_footer,
              values: [
                { key: "rows", value: { source: "core", fieldKey: "totalRows" } },
                { key: "schedule", value: { source: "provider", fieldKey: "schedule" } },
              ],
            },
            controlSize: "small",
          },
          features: {
            pagination: { enabled: false },
            sorting: { mode: "none" },
            tools: { mode: "self-contained", reload: true },
            actions: {
              toolbar: [{
                key: "sync",
                label: labels.action_sync,
                icon: "reload",
                display: "icon-label",
                mode: "primary",
                execution: "provider",
                confirm: {
                  title: labels.sync_title,
                  description: labels.sync_text,
                  okText: labels.sync_ok,
                  cancelText: words.confirm_cancel,
                  alert: { level: "warning", title: labels.sync_alert },
                },
              }],
            },
          },
          signalRoutes: { listens: [phiTaxesTableReloadListen("taxes-sources-reload", IDS.widgetSources)] },
        },
      },
      {
        id: IDS.widgetPresets,
        typeKey: "table",
        label: labels.presets_title,
        config: {
          source: presets,
          presentation: {
            title: labels.presets_title,
            description: labels.presets_description,
            layout: { mode: "auto", overflowX: "auto" },
            columns: [
              { key: "source", fieldKey: "source", title: labels.column_source, renderer: "code", sizing: { mode: "content" } },
              { key: "preset", fieldKey: "preset", title: labels.column_preset, renderer: "code", sizing: { mode: "content" } },
              { key: "label", fieldKey: "label", title: words.column_label, sizing: { mode: "fill", minWidth: 160 } },
              { key: "asOf", fieldKey: "asOf", title: labels.column_as_of, renderer: "date", sizing: { mode: "content" } },
              { key: "countries", fieldKey: "countries", title: labels.column_countries, renderer: "tags", sizing: { mode: "fill", minWidth: 160 } },
            ],
            emptyState: { title: labels.presets_empty_title, description: labels.presets_empty_text },
            footer: { template: labels.presets_footer, values: [{ key: "rows", value: { source: "core", fieldKey: "totalRows" } }] },
            controlSize: "small",
          },
          features: {
            pagination: { enabled: false },
            sorting: { mode: "none" },
            tools: { mode: "self-contained", reload: true },
            actions: {
              row: [
                { key: "preview", label: labels.action_preview, icon: "eye", display: "icon", execution: "signal" },
                { key: "import", label: labels.action_import, icon: "cloud-download", display: "icon", execution: "signal" },
              ],
            },
          },
          signalRoutes: {
            // One announcement, both dialogs and the record and Form in them listening by the action's key.
            emits: [
              phiTaxesTableActionRoute("taxes-presets-open-preview", IDS.overlayPreview),
              phiTaxesTableActionRoute("taxes-presets-record-preview", IDS.widgetPreview),
              phiTaxesTableActionRoute("taxes-presets-open-import", IDS.overlayImport),
              phiTaxesTableActionRoute("taxes-presets-record-import", IDS.overlayImportForm),
            ],
            listens: [phiTaxesTableReloadListen("taxes-presets-reload", IDS.widgetPresets)],
          },
        },
      },
    ],
    formDialogs: [
      phiTaxesFormDialog({
        nodeKey: "overlayImport",
        title: labels.import_title,
        openActionKey: "import",
        formId: PHI_TAXES_FORM_IDS.presetImport,
        submitLabel: labels.import_submit,
        // Core answers the rows' ids, a list: nothing in it reads as a value of a sentence.
        savedMessage: labels.imported,
        cancelLabel: words.dialog_cancel,
        record: { source: presets },
      }),
    ],
    recordDialogs: [{
      key: "taxes-preset-preview",
      overlayId: IDS.overlayPreview,
      layoutId: IDS.layoutPreview,
      widgetId: IDS.widgetPreview,
      title: labels.preview_title,
      label: "tax rate preset preview",
      openActionKey: "preview",
      source: presets,
      fields: [
        { key: "label", fieldKey: "label", label: words.column_label, full: true },
        { key: "source", fieldKey: "source", label: labels.column_source, renderer: "code" },
        { key: "preset", fieldKey: "preset", label: labels.column_preset, renderer: "code" },
        { key: "asOf", fieldKey: "asOf", label: labels.column_as_of, renderer: "date" },
        { key: "countries", fieldKey: "countries", label: labels.column_countries, renderer: "tags" },
        { key: "rows", fieldKey: "rows", label: labels.column_rows, full: true },
      ],
    }],
  });
}
