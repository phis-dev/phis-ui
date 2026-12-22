import { buildPhiRefusedPageTree } from "../../../../components/regions/presets/phi-refused-page-tree";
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
import { PHI_TAXES_DEFINITION_ACCESS } from "../access";
import { getPhiTaxesSettingsPageLabels } from "../labels";
import { createPhiCmsPresetNodes } from "../../../../helpers/cms-preset-nodes";
import {
  buildPhiTaxesDialogNodes,
  createPhiTaxesPageIds,
  loadPhiTaxesWords,
  phiTaxesPageMeta,
} from "./page";
import { buildPhiTaxesRatesParts } from "./rates-page-tree";
import { buildPhiTaxesChangesParts } from "./changes-page-tree";
import { buildPhiTaxesSourcesParts } from "./sources-page-tree";

const PRESET_KEY = PHI_TAXES_PAGE_PRESET_KEYS.settings;
const SYNTHETIC_REGION_ID = -607;

const IDS = createPhiTaxesPageIds(PRESET_KEY, ["widgetOrder"]);

/**
 * The Accounting Settings page `Taxes` of the Taxes Module: everything that defines the Site's taxes, for a
 * Manager on Core's ladder `@phis/server/core:accounting` and the Admin (owner, 2026-12-09), on the shared
 * Settings page shell (SETTINGS.md section 4) -- one Collapsible, a panel per part, each with its (i):
 *
 * - Rates and Registrations (`rates-page-tree.ts`), Changes (`changes-page-tree.ts`) and Rate sources --
 *   one list in the order they are asked, dragged into a new one, with Check now, and their presets with
 *   Import (`sources-page-tree.ts`): each part's Tables as widget sections of its panels, the dialogs they
 *   open placed beside the panels (`buildPhiTaxesDialogNodes`).
 * - Schedule: how many days apart they are checked, a Form of one field reading the schedule as its record
 *   (`PUT /api/site/settings/taxes/sources/schedule`).
 *
 * Anybody else -- an Accountant below Manager, a Maintainer -- is told so in one sentence, and nothing is read.
 */
export async function buildPhiTaxesSettingsPageTree({ page, runtime }: { page: PhiCmsPageNode; runtime: PhiBlockRuntime }): Promise<PhiResolvedCmsPageTree> {
  const [labels, { words }] = await Promise.all([
    getPhiTaxesSettingsPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime)),
    loadPhiTaxesWords(runtime),
  ]);
  const pageMeta = phiTaxesPageMeta(labels.page_title, "Taxes", labels.page_description,
    "The rates, their changes, the registrations and the rate sources, and how often the sources are checked.");
  if (!canPhiViewerAccess(runtime.viewer, PHI_TAXES_DEFINITION_ACCESS)) {
    return buildPhiRefusedPageTree({
      page,
      regionId: SYNTHETIC_REGION_ID,
      pageMeta,
      widgetId: IDS.widgetOrder,
      label: labels.page_title,
      text: words.not_manager,
    });
  }

  const parts = await Promise.all([
    buildPhiTaxesRatesParts(runtime),
    buildPhiTaxesChangesParts(runtime),
    buildPhiTaxesSourcesParts(runtime),
  ]);
  const tree = buildPhiSettingsPageShellTree({
    page,
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    presetKey: PRESET_KEY,
    regionId: SYNTHETIC_REGION_ID,
    label: labels.page_title,
    panels: [
      ...parts.flatMap((part) => part.panels),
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
            card: { presentation: "wash" },
            source: { providerKey: PHI_TAXES_RUNTIME_DATA_PROVIDER_KEYS.sources, resourceKey: RESOURCES.schedule },
          },
        }],
      },
    ],
  });
  const dialogs = buildPhiTaxesDialogNodes({
    nodes: createPhiCmsPresetNodes(page),
    presetKey: PRESET_KEY,
    formDialogs: parts.flatMap((part) => part.formDialogs),
    recordDialogs: parts.flatMap((part) => part.recordDialogs ?? []),
  });

  return {
    ...tree,
    pageMeta,
    overlays: [...tree.overlays, ...dialogs.overlays],
    layoutNodes: [...tree.layoutNodes, ...dialogs.layoutNodes],
    contentWidgets: [...tree.contentWidgets, ...dialogs.contentWidgets],
  };
}
