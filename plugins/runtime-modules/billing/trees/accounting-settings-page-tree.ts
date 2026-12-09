import { createPhiPresetCmsInstanceIdMap } from "../../../../types/cms-instance-id";
import { PHI_CMS_DEFAULT_SLOT_INDEX } from "../../../../constants/cms-layout-types";
import { PhiCmsFlags, PhiCmsPageType } from "../../../../constants/phi-cms";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiBasePageContentScaffold, PHI_BASE_PAGE_LAYOUT_NODE_ID } from "../../../../components/regions/presets/phi-base-page-layout";
import { buildPhiSettingsPageShellTree } from "../../../../components/regions/presets/phi-settings-page-shell-tree";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { canPhiViewerAccess } from "../../../../types/access";
import {
  PHI_BILLING_PAGE_PRESET_KEYS,
  PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_BILLING_RUNTIME_MODULE_ID,
  PHI_BILLING_SETTINGS_PARAM_KEYS as PARAMS,
  PHI_BILLING_SETTINGS_RESOURCE_KEYS as RESOURCES,
} from "../ids";
import { PHI_BILLING_SETTINGS_ACCESS } from "../access";
import { getPhiBillingSettingsPageLabels } from "../labels";

const SYNTHETIC_REGION_ID = -590;

const PRESET_KEY = PHI_BILLING_PAGE_PRESET_KEYS.accountingSettings;

const IDS = createPhiPresetCmsInstanceIdMap({ domain: "page", ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID, presetKey: PRESET_KEY }, [
  "widgetSite",
]);

const STATE_COLORS = { ready: "success", series: "warning", renderer: "warning" } as const;

/**
 * The Accounting Settings page `Billing settings` of the Billing Module, for Admin and Accountant as Core's
 * route (`GET/PUT /api/site/accounting/billing-settings`), on the shared Settings page shell (SETTINGS.md
 * section 4). Core keeps one value under a version; the Page shows it as four Tables, each cell saved as it
 * is changed (the Provider writes the whole value with the change over it, `services/settings-table.tsx`):
 *
 * - Delivery and dunning: the Site's default way (email or post), the payment term of invoices in days, the number series reminders are
 *   numbered from, the default interest, whether a reminder fee carries VAT, and what keeps Core's dunning
 *   from running (`missing`).
 * - Levels: payment reminder (which can be switched off), first and final reminder -- grace period, way,
 *   whether it charges interest, and its fees as one line.
 * - Fees by currency: each level's fee in every currency a payment accepts, those set first.
 * - Suggestions by country: what a country's law suggests, applied by a click and a confirmation, never by
 *   themselves (owner, 2026-12-07).
 *
 * Somebody saving in between is Core's 409: the change is refused and the reader told to reload.
 */
export async function buildPhiBillingAccountingSettingsPageTree({
  page,
  runtime,
}: {
  page: PhiCmsPageNode;
  runtime: PhiBlockRuntime;
}): Promise<PhiResolvedCmsPageTree> {
  const labels = await getPhiBillingSettingsPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  const pageMeta = {
    title: { msgId: 0, source: "Billing", value: labels.pageTitle },
    description: {
      msgId: 0,
      source: "How invoices, credit notes and reminders reach the buyer, and how Core reminds of open invoices.",
      value: labels.pageDescription,
    },
  };
  if (!canPhiViewerAccess(runtime.viewer, PHI_BILLING_SETTINGS_ACCESS)) {
    const nodes = createPhiCmsPresetNodes(page);
    const scaffold = buildPhiBasePageContentScaffold({ page, regionId: SYNTHETIC_REGION_ID });
    return {
      page: nodes.page({ pageType: PhiCmsPageType.Standard }),
      pageMeta,
      regions: [scaffold.region],
      layoutNodes: [scaffold.layoutNode],
      overlays: [],
      contentWidgets: [nodes.widget({
        id: IDS.widgetSite,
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

  // The words the Provider writes into rows and answers, the same for every Table of the Page.
  const params = {
    [PARAMS.noSeriesText]: labels.noSeries,
    [PARAMS.conflictText]: labels.conflict,
    [PARAMS.appliedText]: labels.suggestions.applied,
    [PARAMS.feeInvalidText]: labels.feeInvalid,
    [PARAMS.rateInvalidText]: labels.rateInvalid,
    [PARAMS.baseRateText]: labels.suggestions.baseRate,
    [PARAMS.noteTexts]: labels.suggestions.notes,
  };
  const source = (resourceKey: string) => ({ providerKey: PHI_BILLING_RUNTIME_DATA_PROVIDER_KEYS.settings, resourceKey, params });
  const fixed = {
    pagination: { enabled: false },
    sorting: { mode: "none" },
    tools: { mode: "self-contained", reload: true },
    editing: { mode: "cell" },
  } as const;

  const tree = buildPhiSettingsPageShellTree({
    page,
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    presetKey: PRESET_KEY,
    regionId: SYNTHETIC_REGION_ID,
    label: labels.pageTitle,
    panels: [
      {
        nodeKey: "panelSite",
        title: labels.site.title,
        description: labels.site.description,
        sections: [{
          nodeKey: "widgetSite",
          typeKey: "table",
          label: labels.site.label,
          config: {
            source: source(RESOURCES.site),
            presentation: {
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                {
                  key: "delivery",
                  fieldKey: "delivery",
                  title: labels.site.columns.delivery.title,
                  description: labels.site.columns.delivery.hint,
                  valueMap: labels.channels,
                  editor: { control: "segmented", options: Object.entries(labels.channels).map(([value, label]) => ({ value, label })) },
                  sizing: { mode: "content" },
                },
                {
                  key: "dueDays",
                  fieldKey: "dueDays",
                  title: labels.site.columns.dueDays.title,
                  description: labels.site.columns.dueDays.hint,
                  editor: { prefix: labels.site.columns.dueDays.unit },
                  sizing: { mode: "content" },
                },
                {
                  key: "series",
                  fieldKey: "series",
                  title: labels.site.columns.series.title,
                  description: labels.site.columns.series.hint,
                  editor: { control: "select" },
                  sizing: { mode: "fill", minWidth: 200 },
                },
                {
                  key: "interestRate",
                  fieldKey: "interestRate",
                  title: labels.site.columns.interestRate.title,
                  description: labels.site.columns.interestRate.hint,
                  editor: {},
                  sizing: { mode: "content" },
                },
                {
                  key: "feeTaxable",
                  fieldKey: "feeTaxable",
                  title: labels.site.columns.feeTaxable.title,
                  description: labels.site.columns.feeTaxable.hint,
                  renderer: "switch",
                  editor: { control: "switch" },
                  sizing: { mode: "content" },
                },
                {
                  key: "state",
                  fieldKey: "state",
                  title: labels.site.columns.state.title,
                  description: labels.site.columns.state.hint,
                  renderer: "tags",
                  valueMap: labels.site.states,
                  tagColorMap: STATE_COLORS,
                  sizing: { mode: "content" },
                },
                { key: "updatedAt", fieldKey: "updatedAt", title: labels.site.columns.saved, renderer: "datetime", sizing: { mode: "content" } },
              ],
              controlSize: "small",
              footerOmitted: "The Site's one row of settings, edited in its cells.",
            },
            features: fixed,
          },
        }],
      },
      {
        nodeKey: "panelLevels",
        title: labels.levels.title,
        description: labels.levels.description,
        sections: [{
          nodeKey: "widgetLevels",
          typeKey: "table",
          label: labels.levels.label,
          config: {
            source: source(RESOURCES.levels),
            presentation: {
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "level", fieldKey: "level", title: labels.levels.columns.level, valueMap: labels.levels.names, sizing: { mode: "content" }, sticky: "left" },
                {
                  key: "active",
                  fieldKey: "active",
                  title: labels.levels.columns.active.title,
                  description: labels.levels.columns.active.hint,
                  renderer: "switch",
                  editor: { control: "switch" },
                  sizing: { mode: "content" },
                },
                {
                  key: "graceDays",
                  fieldKey: "graceDays",
                  title: labels.levels.columns.graceDays.title,
                  description: labels.levels.columns.graceDays.hint,
                  editor: { prefix: labels.levels.columns.graceDays.unit },
                  sizing: { mode: "content" },
                },
                {
                  key: "delivery",
                  fieldKey: "delivery",
                  title: labels.levels.columns.delivery.title,
                  description: labels.levels.columns.delivery.hint,
                  valueMap: labels.levelChannels,
                  editor: { control: "select", options: Object.entries(labels.levelChannels).map(([value, label]) => ({ value, label })) },
                  sizing: { mode: "content" },
                },
                {
                  key: "interest",
                  fieldKey: "interest",
                  title: labels.levels.columns.interest.title,
                  description: labels.levels.columns.interest.hint,
                  renderer: "switch",
                  editor: { control: "switch" },
                  sizing: { mode: "content" },
                },
                {
                  key: "fees",
                  fieldKey: "fees",
                  title: labels.levels.columns.fees.title,
                  description: labels.levels.columns.fees.hint,
                  sizing: { mode: "fill", minWidth: 160 },
                },
              ],
              controlSize: "small",
              footerOmitted: "Always the three levels, edited in their cells.",
            },
            features: fixed,
          },
        }],
      },
      {
        nodeKey: "panelFees",
        title: labels.fees.title,
        description: labels.fees.description,
        sections: [{
          nodeKey: "widgetFees",
          typeKey: "table",
          label: labels.fees.label,
          config: {
            source: source(RESOURCES.fees),
            presentation: {
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "currency", fieldKey: "currency", title: labels.fees.currency, renderer: "code", sizing: { mode: "content" }, sticky: "left" },
                ...([1, 2, 3] as const).map((level) => ({
                  key: `level${level}`,
                  fieldKey: `level${level}`,
                  title: labels.levels.names[level],
                  align: "right" as const,
                  editor: {},
                  sizing: { mode: "content" as const },
                })),
              ],
              footer: { template: labels.fees.footer, values: [{ key: "currencies", value: { source: "core", fieldKey: "totalRows" } }] },
              controlSize: "small",
            },
            features: {
              ...fixed,
              search: { enabled: true, placeholder: labels.fees.search, debounceMs: 250 },
              pagination: { enabled: true, pageSize: 10, pageSizes: [10, 50] },
            },
          },
        }],
      },
      {
        nodeKey: "panelSuggestions",
        title: labels.suggestions.title,
        description: labels.suggestions.description,
        sections: [{
          nodeKey: "widgetSuggestions",
          typeKey: "table",
          label: labels.suggestions.label,
          config: {
            source: source(RESOURCES.suggestions),
            presentation: {
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "country", fieldKey: "country", title: labels.suggestions.columns.country, renderer: "code", sizing: { mode: "content" }, sticky: "left" },
                { key: "currency", fieldKey: "currency", title: labels.suggestions.columns.currency, renderer: "code", sizing: { mode: "content" } },
                { key: "fees", fieldKey: "fees", title: labels.suggestions.columns.fees, sizing: { mode: "content" } },
                { key: "interestRate", fieldKey: "interestRate", title: labels.site.columns.interestRate.title, sizing: { mode: "content" } },
                { key: "feeTaxable", fieldKey: "feeTaxable", title: labels.site.columns.feeTaxable.title, renderer: "checkbox", sizing: { mode: "content" } },
                { key: "note", fieldKey: "note", title: labels.suggestions.columns.note, sizing: { mode: "fill", minWidth: 240 } },
              ],
              controlSize: "small",
              footerOmitted: "A short list of countries, each applied by its row action.",
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              tools: { mode: "self-contained", reload: true },
              actions: {
                row: [{
                  key: "apply",
                  label: labels.suggestions.apply.label,
                  icon: "check",
                  display: "icon",
                  execution: "provider",
                  confirm: {
                    title: labels.suggestions.apply.title,
                    description: labels.suggestions.apply.text,
                    okText: labels.suggestions.apply.ok,
                    cancelText: labels.confirmCancel,
                  },
                }],
              },
            },
          },
        }],
      },
    ],
  });

  return { ...tree, pageMeta };
}
