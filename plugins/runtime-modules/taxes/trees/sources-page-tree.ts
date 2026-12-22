import { PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER } from "../../../../constants/core-data-provider-keys";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import {
  PHI_TAXES_FORM_IDS,
  PHI_TAXES_PAGE_PRESET_KEYS,
  PHI_TAXES_PARAM_KEYS,
  PHI_TAXES_RESOURCE_KEYS as RESOURCES,
  PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS,
} from "../ids";
import { getPhiTaxesSourcesPageLabels } from "../labels";
import { createPhiSignalAddress } from "../../../../types/signals";
import {
  createPhiTaxesPageIds,
  loadPhiTaxesWords,
  PHI_TAXES_COLORS,
  phiTaxesFormDialog,
  phiTaxesReloadOnMutation,
  phiTaxesSettingsTableIds,
  phiTaxesTableActionRoute,
  phiTaxesTableReloadListen,
  type PhiTaxesRecordDialog,
  type PhiTaxesSettingsParts,
} from "./page";

// A part of the Settings page `Taxes`, whose preset key its nodes' ids are derived from.
const PRESET_KEY = PHI_TAXES_PAGE_PRESET_KEYS.settings;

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
 * The panel Rate sources of the Settings page `Taxes` (`settings-page-tree.ts`), one list of the sources
 * (owner, 2026-12-09):
 *
 * - Rate sources (`GET .../sources`): in the order they are asked, dragged into a new one in the same Table --
 *   each drop writes the whole order (`PUT /api/site/settings/taxes/sources/order`, every source once) -- with
 *   what each covers, its presets and whether it looks ahead or is billed per request; the schedule under
 *   them. Check now (`POST .../sources/sync`) asks first, warns that a billed source charges for it, and says
 *   what the run found, or that the sources were asked less than 10 minutes ago (`429`). It is disabled while
 *   the Table counts no source, the Table's own `totalRows`.
 * - Presets: what the sources offer. Rows (`GET .../sources/:key/presets/:preset`) shows a preset's rows as
 *   its source answers them now, nothing written; Import opens a Form on the preset for the rates profile,
 *   the day and whether the rows follow the sources, and Core writes all its rows or none.
 */
export async function buildPhiTaxesSourcesParts(runtime: PhiBlockRuntime): Promise<PhiTaxesSettingsParts> {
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

  const sections = [
    {
      nodeKey: "widgetSources",
      typeKey: "table",
      label: labels.sources_title,
      config: {
        source: sources,
        presentation: {
          layout: { mode: "auto", overflowX: "auto" },
          columns: [
            { key: "position", fieldKey: "position", title: labels.column_position, align: "right", sizing: { mode: "content" } },
            { key: "key", fieldKey: "key", title: labels.column_source, renderer: "code", sizing: { mode: "content" } },
            { key: "providerAddonId", fieldKey: "providerAddonId", title: labels.column_addon, valueLabelsProvider: PHI_INSTALLED_ADDONS_OPTIONS_PROVIDER, sizing: { mode: "content" } },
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
          rowReordering: { enabled: true },
          tools: { mode: "self-contained", reload: true },
          actions: {
            toolbar: [{
              key: "sync",
              label: labels.action_sync,
              icon: "cloud-download",
              display: "icon-label",
              mode: "primary",
              execution: "provider",
              /*
               * Nothing to ask while no source is listed. The Table's own count says so; until it has
               * counted, the button stands ready rather than flickering off and on again.
               */
              disabledWhen: {
                source: "widget",
                widgetAddress: createPhiSignalAddress("cms", IDS.widgetSources),
                valuePath: "totalRows",
                operator: "falsy",
                whenUnavailable: "not-matched",
                reason: labels.sources_none_reason,
              },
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
        signalRoutes: {
          // Check now confirms rows and proposes changes.
          emits: [
            phiTaxesReloadOnMutation("taxes-sources-checked-rates", phiTaxesSettingsTableIds().widgetRates),
            phiTaxesReloadOnMutation("taxes-sources-checked-changes", phiTaxesSettingsTableIds().widgetChanges),
          ],
          listens: [phiTaxesTableReloadListen("taxes-sources-reload", IDS.widgetSources)],
        },
      },
    },
    {
      nodeKey: "widgetPresets",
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
  ];
  const formDialogs = [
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
      // Every imported row is a change, proposed and confirmed at once.
      reloadTableIds: [phiTaxesSettingsTableIds().widgetRates, phiTaxesSettingsTableIds().widgetChanges],
    }),
  ];
  const recordDialogs: PhiTaxesRecordDialog[] = [{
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
  }];
  return {
    panels: [{ nodeKey: "panelSources", title: labels.sources_title, description: labels.sources_description, sections }],
    formDialogs,
    recordDialogs,
  };
}
