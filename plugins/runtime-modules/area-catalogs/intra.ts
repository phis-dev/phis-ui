import type { PhiSiteModuleServerAreaContributions } from "../site-modules";
import { PHI_INTRA_RUNTIME_MODULE_AREA_CONTRIBUTIONS } from "../area-contributions/intra";
import { PHI_INTRA_RUNTIME_AREA_DEFINITIONS } from "../area-definitions";
import { createPhiAreaRuntimeModuleCatalog } from "./area-catalog";

/** The Internal Area's catalog; see `createPhiAreaRuntimeModuleCatalog`. */
export function createPhiIntraRuntimeModuleCatalog(
  siteModules: PhiSiteModuleServerAreaContributions = {},
) {
  return createPhiAreaRuntimeModuleCatalog(
    "intra",
    PHI_INTRA_RUNTIME_MODULE_AREA_CONTRIBUTIONS,
    PHI_INTRA_RUNTIME_AREA_DEFINITIONS,
    siteModules,
  );
}

export const PHI_INTRA_RUNTIME_MODULE_CATALOG = createPhiIntraRuntimeModuleCatalog();
