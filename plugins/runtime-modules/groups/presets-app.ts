import type { PhiCmsRoutePresetDescriptor } from "../../../types/cms-module-descriptors";
import { buildPhiSidebarRoutePresetDescriptor } from "../sidebar-route";
import { PHI_GROUPS_RUNTIME_MODULE_ID } from "./ids";

/** The App's Groups page, apart from the administration's (`presets.ts`), which the App does not carry. */
export const PHI_GROUPS_APP_ROUTES = [
  buildPhiSidebarRoutePresetDescriptor({
    area: "app",
    anchor: "main",
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    presetKey: "app-groups-page",
    overlays: true,
    title: "Groups",
    // Anyone signed in: the page answers "which groups am I in and what may I do there", and having no
    // group is an answer rather than a reason to hide the page.
    path: "/groups",
    itemKey: "@phis/ui/modules/groups/nav/app/groups",
    icon: "antd:block",
    loadTree: ({ page, runtime }) =>
      import("./trees/phi-default-app-groups-page-tree")
        .then((module) => module.buildPhiDefaultAppGroupsPageTree({ page, runtime })),
  }),
] satisfies readonly PhiCmsRoutePresetDescriptor[];
