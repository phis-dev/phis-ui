import type { PhiCmsRoutePresetDescriptor } from "../../../types/cms-module-descriptors";
import { buildPhiSidebarRoutePresetDescriptor } from "../sidebar-route";
import { PHI_ACCESS_ADMIN_PAGE_PRESET_KEY, PHI_ACCESS_RUNTIME_MODULE_ID } from "./ids";

/*
 * In the Admin's Settings, so the entry is a Site Admin's, as the routes behind it are
 * (`/api/site/admin/access-records`, `/api/site/admin/access-log-grants`: Site Admin only).
 */
export const PHI_ACCESS_RUNTIME_MODULE_ROUTES = [
  buildPhiSidebarRoutePresetDescriptor({
    area: "admin",
    anchor: "settings",
    ownerModuleId: PHI_ACCESS_RUNTIME_MODULE_ID,
    presetKey: PHI_ACCESS_ADMIN_PAGE_PRESET_KEY,
    title: "Visitor log",
    path: "/settings/visitor-log",
    itemKey: "@phis/ui/modules/access/nav/admin/settings/visitor-log",
    icon: "antd:eye",
    overlays: true,
    loadTree: ({ page, runtime }) =>
      import("./trees/phi-default-admin-access-page-tree")
        .then((module) => module.buildPhiDefaultAdminAccessPageTree({ page, runtime })),
  }),
] satisfies readonly PhiCmsRoutePresetDescriptor[];
