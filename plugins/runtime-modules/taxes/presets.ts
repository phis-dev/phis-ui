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
import type { PhiViewerAccessPolicy } from "../../../types/access";
import { PHI_TAXES_DEFINITION_ACCESS, PHI_TAXES_STAFF_ACCESS } from "./access";

type TreeLoader = (input: { page: PhiCmsPageNode; runtime: PhiBlockRuntime }) => Promise<PhiResolvedCmsPageTree>;

type PhiTaxesPage = {
  presetKey: string;
  title: string;
  path: string;
  itemKey: string;
  icon: string;
  overlays?: true;
  loadTree: TreeLoader;
};

/** The daily Accounting Pages, in the order the container `Taxes` lists them. */
const DAILY_PAGES = [
  {
    presetKey: PHI_TAXES_PAGE_PRESET_KEYS.journal,
    overlays: true,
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
] as const satisfies readonly PhiTaxesPage[];

/*
 * One entry in the Accounting sidebar's body, `Taxes`, a container of the three daily Pages for Admin and
 * Accountant, as Core's routes are (owner, 2026-12-06). A Page is never a folder: the container has no Page
 * of its own, its Pages lie side by side under `/taxes`, and the folder's address leads to Journal
 * (`folderTarget`). The entry rides on the Journal route, as an entry rides on a route; the others carry
 * none of their own. Every entry names its Page by preset, never by path.
 *
 * What defines the taxes -- rates, registrations, changes, rate sources, their order and schedule -- is one
 * page of the Area's Settings container, `Taxes` (`/settings/taxes`), its parts as Collapsible panels, for a
 * Manager of Accounting and the Admin (owner, 2026-12-09). The Pages Rates, Changes and Sources it replaced,
 * and their addresses under `/taxes`, are gone.
 */
const CONTAINER: PhiCmsNavigationInjectionItemDescriptor = {
  itemKey: PHI_TAXES_NAV_ITEM_KEYS.container,
  label: { defaultMessage: "Taxes" },
  icon: "antd:audit",
  accessPolicy: PHI_TAXES_STAFF_ACCESS,
  folderTarget: PHI_TAXES_NAV_ITEM_KEYS.journal,
  children: DAILY_PAGES.map((entry) => ({
    itemKey: entry.itemKey,
    label: { defaultMessage: entry.title },
    icon: entry.icon,
    accessPolicy: PHI_TAXES_STAFF_ACCESS,
    routePresetKey: entry.presetKey,
  })),
};

/** A sidebar Page of the Settings container with the policy that says who is shown its entry. */
function settingsPage(
  entry: PhiTaxesPage,
  accessPolicy: PhiViewerAccessPolicy,
): PhiCmsRoutePresetDescriptor {
  const descriptor = buildPhiSidebarRoutePresetDescriptor({
    area: "accounting",
    anchor: "settings",
    ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
    ...entry,
  });
  return {
    ...descriptor,
    navigation: descriptor.navigation?.map((injection) => ({ ...injection, item: { ...injection.item, accessPolicy } })),
  };
}

export const PHI_TAXES_RUNTIME_MODULE_ROUTES = [
  ...DAILY_PAGES.map((entry, index): PhiCmsRoutePresetDescriptor => ({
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
    ...("overlays" in entry ? { overlays: entry.overlays } : {}),
    loadTree: entry.loadTree,
  })),
  // `/settings/taxes` lies beneath no other route of the Area.
  settingsPage({
    presetKey: PHI_TAXES_PAGE_PRESET_KEYS.settings,
    overlays: true,
    title: "Taxes",
    path: "/settings/taxes",
    itemKey: PHI_TAXES_NAV_ITEM_KEYS.settings,
    icon: "antd:clock-circle",
    loadTree: ({ page, runtime }) =>
      import("./trees/settings-page-tree").then((module) => module.buildPhiTaxesSettingsPageTree({ page, runtime })),
  }, PHI_TAXES_DEFINITION_ACCESS),
] satisfies readonly PhiCmsRoutePresetDescriptor[];
