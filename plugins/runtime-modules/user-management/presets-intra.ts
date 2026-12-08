import type { PhiCmsRoutePresetDescriptor } from "../../../types/cms-module-descriptors";
import { buildPhiSidebarRoutePresetDescriptor } from "../sidebar-route";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID, PHI_USER_MANAGEMENT_STAFF_ACCESS_PAGE_PRESET_KEY } from "./ids";

/** The Internal Area's Page, apart from the Admin's (`presets.ts`), which the Internal Area does not carry. */
export const PHI_USER_MANAGEMENT_INTRA_ROUTES = [
  /*
   * Where an Add-on's Manager hands out its levels and duties (0.12, K9): in the Internal Area, where the
   * Add-on's staff work, under Settings -- giving access is configuring the team. The entry states no
   * policy of its own: none can say "Manager of some Add-on" (a `levels` policy names one ladder), so it
   * is shown to whoever the Area admits, and the Page offers only the Add-ons the viewer may grant on.
   */
  buildPhiSidebarRoutePresetDescriptor({
    area: "intra",
    anchor: "settings",
    ownerModuleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    presetKey: PHI_USER_MANAGEMENT_STAFF_ACCESS_PAGE_PRESET_KEY,
    title: "Staff access",
    path: "/settings/staff-access",
    itemKey: "@phis/ui/modules/user-management/nav/intra/settings/staff-access",
    icon: "antd:safety-certificate",
    loadTree: ({ page, runtime }) =>
      import("./trees/phi-default-intra-staff-access-page-tree")
        .then((module) => module.buildPhiDefaultIntraStaffAccessPageTree({ page, runtime })),
  }),
] satisfies readonly PhiCmsRoutePresetDescriptor[];
