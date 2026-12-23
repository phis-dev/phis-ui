import type { PhiCmsRoutePresetDescriptor } from "../../../types/cms-module-descriptors";
import { buildPhiSidebarRoutePresetDescriptor } from "../sidebar-route";
import { PHI_GROUPS_RUNTIME_MODULE_ID } from "./ids";

/*
 * One file per Area: what an Area's contribution imports is all it carries, so the App's Groups page
 * brings none of the administration (`presets-app.ts`, `server-app.ts`). The Builder merges both.
 */
export const PHI_GROUPS_ADMIN_ROUTES = [
  buildPhiSidebarRoutePresetDescriptor({
    area: "admin",
    anchor: "main",
    ownerModuleId: PHI_GROUPS_RUNTIME_MODULE_ID,
    presetKey: "admin-groups-page",
    overlays: true,
    title: "Groups",
    // Entry is Maintainer, which the Core Admin override widens to Admin -- a group is an authorization
    // unit Pages, Navigation, and Assets refer to, so making one is Site administration. A group's own
    // Manager administers their group where they work, not here.
    path: "/groups",
    itemKey: "@phis/ui/modules/groups/nav/admin/groups",
    icon: "antd:block",
    loadTree: ({ page, runtime }) =>
      import("./trees/phi-default-admin-groups-page-tree")
        .then((module) => module.buildPhiDefaultAdminGroupsPageTree({ page, runtime })),
  }),
] satisfies readonly PhiCmsRoutePresetDescriptor[];
