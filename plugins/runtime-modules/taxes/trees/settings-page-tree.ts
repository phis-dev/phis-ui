import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import type { PhiBlockRuntime } from "../../../../types";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";
import { buildPhiSettingsPageShellTree } from "../../../../components/regions/presets/phi-settings-page-shell-tree";
import { canPhiViewerAccess } from "../../../../types/access";
import {
  PHI_TAXES_FORM_IDS,
  PHI_TAXES_PAGE_PRESET_KEYS,
  PHI_TAXES_RESOURCE_KEYS as RESOURCES,
  PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_TAXES_RUNTIME_MODULE_ID,
} from "../ids";
import { PHI_TAXES_SETTINGS_ACCESS } from "../access";
import { getPhiTaxesSettingsPageLabels } from "../labels";
import { buildPhiTaxesPageTree, createPhiTaxesPageIds, loadPhiTaxesWords, phiTaxesPageMeta } from "./page";

const PRESET_KEY = PHI_TAXES_PAGE_PRESET_KEYS.settings;
const SYNTHETIC_REGION_ID = -607;

const IDS = createPhiTaxesPageIds(PRESET_KEY, ["widgetOrder"]);

/**
 * The Accounting Settings page `Taxes` of the Taxes Module, for the Site's administrator alone, on the
 * shared Settings page shell (SETTINGS.md section 4):
 *
 * - Order: the rate sources as a Table whose rows are dragged into the order they are asked in; each drop
 *   writes the whole order (`PUT /api/site/settings/taxes/sources/order`, every source once).
 * - Schedule: how many days apart they are asked, a Form of one field reading the schedule as its record
 *   (`PUT /api/site/settings/taxes/sources/schedule`).
 *
 * An Accountant reads the order on the Sources page; this page says so to anybody else.
 */
export async function buildPhiTaxesSettingsPageTree({ page, runtime }: { page: PhiCmsPageNode; runtime: PhiBlockRuntime }): Promise<PhiResolvedCmsPageTree> {
  const [labels, { words }] = await Promise.all([
    getPhiTaxesSettingsPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    loadPhiTaxesWords(runtime),
  ]);
  const pageMeta = phiTaxesPageMeta(labels.page_title, "Taxes", labels.page_description,
    "The order the rate sources are asked in, and how often.");
  if (!canPhiViewerAccess(runtime.viewer, PHI_TAXES_SETTINGS_ACCESS)) {
    return buildPhiTaxesPageTree({
      page,
      runtime,
      presetKey: PRESET_KEY,
      regionId: SYNTHETIC_REGION_ID,
      access: PHI_TAXES_SETTINGS_ACCESS,
      denied: { widgetId: IDS.widgetOrder, label: labels.page_title, text: words.not_admin },
      pageMeta,
      sections: [],
    });
  }

  const tree = buildPhiSettingsPageShellTree({
    page,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    presetKey: PRESET_KEY,
    regionId: SYNTHETIC_REGION_ID,
    label: labels.page_title,
    panels: [
      {
        nodeKey: "panelOrder",
        title: labels.order_title,
        description: labels.order_description,
        sections: [{
          nodeKey: "widgetOrder",
          typeKey: "table",
          label: labels.order_label,
          config: {
            source: { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.sources, resourceKey: RESOURCES.order },
            presentation: {
              layout: { mode: "auto", overflowX: "auto" },
              columns: [
                { key: "position", fieldKey: "position", title: labels.column_position, align: "right", sizing: { mode: "content" } },
                { key: "key", fieldKey: "key", title: labels.column_source, renderer: "code", sizing: { mode: "content" } },
                { key: "providerAddonId", fieldKey: "providerAddonId", title: labels.column_addon, renderer: "code", sizing: { mode: "content" } },
                { key: "countries", fieldKey: "countries", title: labels.column_countries, renderer: "tags", sizing: { mode: "fill", minWidth: 128 } },
              ],
              emptyState: { title: labels.order_empty_title, description: labels.order_empty_text },
              footer: { template: labels.order_footer, values: [{ key: "rows", value: { source: "core", fieldKey: "totalRows" } }] },
              controlSize: "small",
            },
            features: {
              pagination: { enabled: false },
              sorting: { mode: "none" },
              rowReordering: { enabled: true },
              tools: { mode: "self-contained", reload: true },
            },
          },
        }],
      },
      {
        nodeKey: "panelSchedule",
        title: labels.schedule_title,
        description: labels.schedule_description,
        sections: [{
          kind: "form",
          nodeKey: "widgetScheduleForm",
          formId: PHI_TAXES_FORM_IDS.schedule,
          label: labels.schedule_label,
          savedMessage: labels.saved,
          configOverrides: {
            source: { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.sources, resourceKey: RESOURCES.schedule },
          },
        }],
      },
    ],
  });

  return { ...tree, pageMeta };
}
