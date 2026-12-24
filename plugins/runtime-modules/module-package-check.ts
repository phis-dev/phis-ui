import { readPhisModulePackageDeclaration } from "@phis/contracts/catalog";

import type { PhiCmsAreaKey } from "../../constants/cms-areas";
import { collectPhiSiteModuleServerAreaContributions } from "../../module-projection";
import type { PhiModuleServerContributions } from "../../module";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import type { PhiRuntimeModuleCatalog } from "../../types/cms-plugins";
import { createPhiAccountingRuntimeModuleCatalog } from "./area-catalogs/accounting";
import { createPhiAdminRuntimeModuleCatalog } from "./area-catalogs/admin";
import { createPhiAppRuntimeModuleCatalog } from "./area-catalogs/app";
import { createPhiEditorRuntimeModuleCatalog } from "./area-catalogs/editor";
import { createPhiIntraRuntimeModuleCatalog } from "./area-catalogs/intra";
import { createPhiPublicRuntimeModuleCatalog } from "./area-catalogs/public";
import { createPhiBuilderRuntimeModuleCatalog } from "./catalog";
import { resolvePhiCmsDescriptorCatalog } from "./descriptor-compiler";
import type { PhiSiteModuleServerAreaContributions } from "./site-modules";

/**
 * What a Site build would refuse of one Module package, asked in the package's own tests
 * (THIRD_PARTY_MODULES.md, "Checking a Module package").
 *
 * Nothing here is a rule of its own. The package's `package.json#phis` is read as `phis-site module` reads it
 * (`readPhisModulePackageDeclaration`), its Server contributions are placed as the generated projection
 * places them (`collectPhiSiteModuleServerAreaContributions`), and the result goes into the catalogs a
 * Site builds beside phis-ui's own Modules: one per Area the package's Modules serve, as that Area's host
 * builds it, and the Builder's, which holds every Area at once. Each catalog is compiled by the descriptor
 * compiler, which is where a namespaced navigation key, a route path, a preset identity, a Page or a
 * shell in an Area the Module was not admitted to, or Dashboard cards outside its Areas are refused. A
 * rule that changes there changes here, because it is the same code.
 *
 * The compiler stops at the first fault of a catalog, so a package with several faults sees one per
 * catalog -- the same one in every catalog that holds it, reported once with all of them -- and sees the
 * next after fixing it. An empty list is what a Site build accepts of this package beside phis-ui's own
 * Modules; another installed package can still contest an address or a key, which only the Site sees.
 */
export type PhiModulePackageFinding = {
  /**
   * The catalogs that refused it, by Area; `builder` is the Builder's, which holds every Area. Empty
   * when it was refused before any catalog: reading `package.json#phis` or placing the contributions.
   */
  areas: readonly PhiCmsAreaKey[];
  message: string;
};

/** Each live Area's catalog as its host builds it; the Builder's is built apart, with every Area. */
const PHI_LIVE_AREA_CATALOGS: Readonly<Record<
  Exclude<PhiCmsAreaKey, "builder">,
  (siteModules: PhiSiteModuleServerAreaContributions) => PhiRuntimeModuleCatalog
>> = {
  public: createPhiPublicRuntimeModuleCatalog,
  app: createPhiAppRuntimeModuleCatalog,
  admin: createPhiAdminRuntimeModuleCatalog,
  editor: createPhiEditorRuntimeModuleCatalog,
  accounting: createPhiAccountingRuntimeModuleCatalog,
  intra: createPhiIntraRuntimeModuleCatalog,
};

function readMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function checkPhiModulePackage(input: {
  /** The package's parsed `package.json`, or at least its `phis` key. */
  packageJson: unknown;
  /** What the package's `./server` door exports as `phiModuleServerContributions`. */
  contributions: PhiModuleServerContributions;
}): PhiModulePackageFinding[] {
  let siteModules: PhiSiteModuleServerAreaContributions;
  let areas: PhiCmsAreaKey[];
  try {
    const declaration = readPhisModulePackageDeclaration(input.packageJson);
    if (!declaration) {
      return [{
        areas: [],
        message: "package.json has no `phis` key: a Module package declares its Modules and their Areas there.",
      }];
    }
    const placements = declaration.modules.map(({ moduleId, eligibleAreas }) => ({
      moduleId: moduleId as PhiRuntimeModuleId,
      eligibleAreas,
    }));
    siteModules = collectPhiSiteModuleServerAreaContributions({ placements, contributions: input.contributions });
    areas = [...new Set(placements.flatMap((placement) => placement.eligibleAreas))];
  } catch (error) {
    return [{ areas: [], message: readMessage(error) }];
  }

  const findings = new Map<string, PhiCmsAreaKey[]>();
  const compile = (area: PhiCmsAreaKey, build: () => PhiRuntimeModuleCatalog) => {
    try {
      resolvePhiCmsDescriptorCatalog(build());
    } catch (error) {
      const message = readMessage(error);
      findings.set(message, [...(findings.get(message) ?? []), area]);
    }
  };
  for (const area of areas) {
    if (area !== "builder") {
      compile(area, () => PHI_LIVE_AREA_CATALOGS[area](siteModules));
    }
  }
  compile("builder", () => createPhiBuilderRuntimeModuleCatalog(siteModules));
  return [...findings].map(([message, refusedIn]) => ({ areas: refusedIn, message }));
}
