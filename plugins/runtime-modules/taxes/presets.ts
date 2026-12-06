import type {
  PhiCmsNavigationInjectionItemDescriptor,
  PhiCmsRoutePresetDescriptor,
} from "../../../types/cms-module-descriptors";
import type { PhiBlockRuntime } from "../../../types";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../types/cms";
import { PHI_BASE_PAGE_LAYOUT_VERSION } from "../../../components/regions/presets/phi-base-page-layout";
import { buildPhiSidebarRoutePresetDescriptor } from "../sidebar-route";
import { resolvePhiAreaRootRouteNavKey } from "../area-root-route";
import { PHI_TAXES_NAV_ITEM_KEYS, PHI_TAXES_PAGE_PRESET_KEYS, PHI_TAXES_RUNTIME_MODULE_ID } from "./ids";
import { PHI_TAXES_SETTINGS_ACCESS, PHI_TAXES_STAFF_ACCESS } from "./access";

type TreeLoader = (input: { page: PhiCmsPageNode; runtime: PhiBlockRuntime }) => Promise<PhiResolvedCmsPageTree>;

/** The six Accounting Pages, in the order the container lists them. */
const PAGES = [
  {
    presetKey: PHI_TAXES_PAGE_PRESET_KEYS.rates,
    title: "Rates",
    path: "/taxes/rates",
    itemKey: PHI_TAXES_NAV_ITEM_KEYS.rates,
    icon: "antd:table",
    loadTree: ({ page, runtime }) => import("./trees/rates-page-tree").then((module) => module.buildPhiTaxesRatesPageTree({ page, runtime })),
  },
  {
    presetKey: PHI_TAXES_PAGE_PRESET_KEYS.changes,
    title: "Changes",
    path: "/taxes/changes",
    itemKey: PHI_TAXES_NAV_ITEM_KEYS.changes,
    icon: "antd:history",
    loadTree: ({ page, runtime }) => import("./trees/changes-page-tree").then((module) => module.buildPhiTaxesChangesPageTree({ page, runtime })),
  },
  {
    presetKey: PHI_TAXES_PAGE_PRESET_KEYS.sources,
    title: "Sources",
    path: "/taxes/sources",
    itemKey: PHI_TAXES_NAV_ITEM_KEYS.sources,
    icon: "antd:cloud-download",
    loadTree: ({ page, runtime }) => import("./trees/sources-page-tree").then((module) => module.buildPhiTaxesSourcesPageTree({ page, runtime })),
  },
  {
    presetKey: PHI_TAXES_PAGE_PRESET_KEYS.journal,
    title: "Journal",
    path: "/taxes/journal",
    itemKey: PHI_TAXES_NAV_ITEM_KEYS.journal,
    icon: "antd:read",
    loadTree: ({ page, runtime }) => import("./trees/journal-page-tree").then((module) => module.buildPhiTaxesJournalPageTree({ page, runtime })),
  },
  {
    presetKey: PHI_TAXES_PAGE_PRESET_KEYS.report,
    title: "Report",
    path: "/taxes/report",
    itemKey: PHI_TAXES_NAV_ITEM_KEYS.report,
    icon: "antd:file-text",
    loadTree: ({ page, runtime }) => import("./trees/report-page-tree").then((module) => module.buildPhiTaxesReportPageTree({ page, runtime })),
  },
  {
    presetKey: PHI_TAXES_PAGE_PRESET_KEYS.recordings,
    title: "Failed recordings",
    path: "/taxes/failed-recordings",
    itemKey: PHI_TAXES_NAV_ITEM_KEYS.recordings,
    icon: "antd:warning",
    loadTree: ({ page, runtime }) =>
      import("./trees/recordings-page-tree").then((module) => module.buildPhiTaxesRecordingsPageTree({ page, runtime })),
  },
] as const satisfies readonly {
  presetKey: string;
  title: string;
  path: string;
  itemKey: string;
  icon: string;
  loadTree: TreeLoader;
}[];

/*
 * One entry in the Accounting sidebar's body, `Taxes`, a container of the six Pages for Admin and
 * Accountant, as Core's routes are (owner, 2026-12-06). A Page is never a folder: the container has no Page
 * of its own, its Pages lie side by side under `/taxes`, and the folder's address leads to Rates
 * (`folderTarget`). The entry rides on the Rates route, as an entry rides on a route; the others carry
 * none of their own. Every entry names its Page by preset, never by path.
 */
const CONTAINER: PhiCmsNavigationInjectionItemDescriptor = {
  itemKey: PHI_TAXES_NAV_ITEM_KEYS.container,
  label: { defaultMessage: "Taxes" },
  icon: "antd:audit",
  accessPolicy: PHI_TAXES_STAFF_ACCESS,
  folderTarget: PHI_TAXES_NAV_ITEM_KEYS.rates,
  children: PAGES.map((entry) => ({
    itemKey: entry.itemKey,
    label: { defaultMessage: entry.title },
    icon: entry.icon,
    accessPolicy: PHI_TAXES_STAFF_ACCESS,
    routePresetKey: entry.presetKey,
  })),
};

export const PHI_TAXES_RUNTIME_MODULE_ROUTES = [
  ...PAGES.map((entry, index): PhiCmsRoutePresetDescriptor => ({
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    presetKey: entry.presetKey,
    // Built on the Area's own page tree, as every Accounting sidebar Page (`sidebar-route.ts`).
    presetVersion: 1 + PHI_BASE_PAGE_LAYOUT_VERSION,
    area: "accounting",
    title: entry.title,
    path: entry.path,
    navigation: index === 0
      ? [{ navKey: resolvePhiAreaRootRouteNavKey("accounting"), anchor: "main", item: CONTAINER }]
      : [],
    loadTree: entry.loadTree,
  })),
  /*
   * The order and the schedule of the rate sources: a page of the Area's Settings container (`settings`
   * anchor, SETTINGS.md), the Site administrator's alone, as Core's Settings routes are. `/settings/taxes`
   * lies beneath no other route of the Area.
   */
  (() => {
    const descriptor = buildPhiSidebarRoutePresetDescriptor({
      area: "accounting",
      anchor: "settings",
      ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
      presetKey: PHI_TAXES_PAGE_PRESET_KEYS.settings,
      title: "Taxes",
      path: "/settings/taxes",
      itemKey: PHI_TAXES_NAV_ITEM_KEYS.settings,
      icon: "antd:clock-circle",
      loadTree: ({ page, runtime }) =>
        import("./trees/settings-page-tree").then((module) => module.buildPhiTaxesSettingsPageTree({ page, runtime })),
    });
    return {
      ...descriptor,
      navigation: descriptor.navigation?.map((injection) => ({
        ...injection,
        item: { ...injection.item, accessPolicy: PHI_TAXES_SETTINGS_ACCESS },
      })),
    };
  })(),
] satisfies readonly PhiCmsRoutePresetDescriptor[];
