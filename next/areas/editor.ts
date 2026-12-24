import "server-only";

import { createPhiEditorRuntimeModuleCatalog } from "../../plugins/runtime-modules/area-catalogs/editor";
import { createPhiNextCmsSiteBridge } from "../site-bridge";
import type { PhiSiteModuleServerAreaContributions } from "../../plugins/runtime-modules/site-modules";
import type { PhiCmsAreaKey } from "../../constants/cms-areas";
import type { PhiRuntimeModuleCatalog } from "../../types/cms-plugins";

/**
 * The Area host, given what this Site installed.
 *
 * The projection arrives as an argument because a Site build cannot redirect an import that happens
 * inside `@phis/ui`; the Skeleton passes it in once and never changes again when a Module is added.
 */
export function createPhiEditorCmsSiteBridge(
  siteModules: PhiSiteModuleServerAreaContributions = {},
) {
  const editorCatalog = createPhiEditorRuntimeModuleCatalog(siteModules);
  /*
   * The other Areas' catalogs, for the Pages workspace, which lists and reads their Module Pages on the
   * server. Each is loaded where somebody opens that Area, and none has a Client Module of its own reached
   * from here (`validate-area-client-reach`).
   */
  const loaders: Partial<Record<PhiCmsAreaKey, () => Promise<PhiRuntimeModuleCatalog>>> = {
    public: async () => (await import("../../plugins/runtime-modules/area-catalogs/public"))
      .createPhiPublicRuntimeModuleCatalog(siteModules),
    app: async () => (await import("../../plugins/runtime-modules/area-catalogs/app"))
      .createPhiAppRuntimeModuleCatalog(siteModules),
    accounting: async () => (await import("../../plugins/runtime-modules/area-catalogs/accounting"))
      .createPhiAccountingRuntimeModuleCatalog(siteModules),
    admin: async () => (await import("../../plugins/runtime-modules/area-catalogs/admin"))
      .createPhiAdminRuntimeModuleCatalog(siteModules),
    intra: async () => (await import("../../plugins/runtime-modules/area-catalogs/intra"))
      .createPhiIntraRuntimeModuleCatalog(siteModules),
    editor: async () => editorCatalog,
  };
  // Composed once per bridge: a catalog depends on the build, not on a request.
  const catalogs = new Map<PhiCmsAreaKey, Promise<PhiRuntimeModuleCatalog>>();
  const loadTargetAreaCatalog = (area: PhiCmsAreaKey) => {
    const known = catalogs.get(area);
    if (known) return known;
    const load = loaders[area];
    if (!load) throw new Error(`The Editor has no Module catalog for Area "${area}".`);
    const catalog = load();
    catalogs.set(area, catalog);
    return catalog;
  };
  return createPhiNextCmsSiteBridge({
    runtimeModuleCatalog: Object.assign(editorCatalog, { loadTargetAreaCatalog }),
  });
}

export const PHI_EDITOR_CMS_SITE_BRIDGE = createPhiEditorCmsSiteBridge();
