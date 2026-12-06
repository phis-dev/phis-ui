import "server-only";

import { cache } from "react";

import type { PhiCmsSiteBridge } from "../../types/cms-plugins";
import {
  resolvePhiCmsAreaRuntimeModuleScope,
  resolvePhiCmsTreeRuntimeRegistry,
} from "./phi-cms-runtime-registry";
import { loadPhiCmsRootRequest } from "../../server-helpers/cms-root";
import {
  materializePhiRuntimeControllerSettings,
  selectPhiAreaRunControllerSettings,
} from "../runtime/runtime-controller-materialization";
import { isPhiCmsOverlayDeferredWhenClosed } from "../../types/cms-overlay";
import { resolvePhiRuntimeControllerDefinitions } from "../../plugins/runtime-modules/resolver";
import {
  buildPhiRuntimeModuleAccessRegistry,
  filterPhiCmsRenderableTreeForViewer,
} from "../../helpers/cms-access-policy";

/**
 * Everything an Area's own render needs, resolved once per request.
 *
 * The Area is rendered by two Layouts now, not one: a boundary that holds the guards, the providers and
 * the Area Overlays, and inside it a Shell that draws the Area-owned Regions. They are separate Layouts
 * because the root of an Area draws no Shell at all, and Next only mounts and unmounts a Layout when the
 * branch it belongs to changes -- a decision taken inside one Layout would survive a client navigation
 * that was supposed to change it.
 *
 * Splitting them means both need the same resolved tree, module scope and registry. This is where that
 * is worked out, behind `cache`, so the second caller pays nothing. Keying on the path rather than on
 * the array it came from is what lets a Layout, which receives no catch-all segments, share the entry
 * with a Page that does.
 */

/** The same key grammar `cms-root.ts` uses: a separator no path segment can contain. */
const PATH_KEY_SEPARATOR = String.fromCharCode(0);

const loadPhiCmsAreaRenderScopeCached = cache(async function loadPhiCmsAreaRenderScopeCached(
  root: string,
  pathKey: string,
  cmsBridge: PhiCmsSiteBridge,
) {
  const path = pathKey.length > 0 ? pathKey.split(PATH_KEY_SEPARATOR) : undefined;
  const rootScope = await loadPhiCmsRootRequest({ root, path, cmsBridge });
  const { resolvedAreaPreset, runtime } = rootScope;
  const layoutTree = resolvedAreaPreset ?? null;

  const runtimeModuleScope = await resolvePhiCmsAreaRuntimeModuleScope({
    cmsBridge,
    area: runtime.area,
    areaModules: rootScope.areaModules,
    serverCapabilities: rootScope.requestContext.serverCapabilities,
  });
  const filteredLayoutTree = layoutTree
    ? filterPhiCmsRenderableTreeForViewer({
        tree: layoutTree,
        viewer: runtime.viewer,
        registry: buildPhiRuntimeModuleAccessRegistry(runtimeModuleScope.moduleSet),
      })
    : null;
  const runtimeRegistry = await resolvePhiCmsTreeRuntimeRegistry({
    moduleScope: runtimeModuleScope,
    trees: filteredLayoutTree ? [filteredLayoutTree] : [],
  });
  /*
   * The `area` Controllers this Area runs on every Page: the ones its shell uses. A Page reads the same
   * answer to know which it configures and which it mounts itself (`phi-cms-page-render-scope.tsx`).
   */
  const areaRunControllerSettings = selectPhiAreaRunControllerSettings({
    tree: filteredLayoutTree,
    settings: runtimeModuleScope.moduleSet.areaControllerSettings,
    index: runtimeModuleScope.moduleSet,
  });
  return {
    rootScope,
    runtime,
    runtimeModuleScope,
    filteredLayoutTree,
    runtimeRegistry,
    areaRunControllerSettings,
  };
});

/**
 * The Controllers the Area's own render mounts, and the code that runs them.
 *
 * Kept apart from the scope above because only the Layout that draws the Area needs them. An Overlay
 * opened later asks for the same scope from a request of its own and mounts its own Controllers; it
 * would otherwise load every Area Controller's module to throw the result away.
 */
const loadPhiCmsAreaRenderControllersCached = cache(async function loadPhiCmsAreaRenderControllersCached(
  root: string,
  pathKey: string,
  cmsBridge: PhiCmsSiteBridge,
) {
  const { filteredLayoutTree, runtimeModuleScope, areaRunControllerSettings } =
    await loadPhiCmsAreaRenderScopeCached(root, pathKey, cmsBridge);
  const registeredControllerSettings = filteredLayoutTree
    ? materializePhiRuntimeControllerSettings({
        tree: filteredLayoutTree,
        ownerMountScope: "area",
        widgetPluginsByType: runtimeModuleScope.widgetDefinitionsByType,
        baseSettings: areaRunControllerSettings,
        activeControllerTypes: [...runtimeModuleScope.moduleSet.controllerDescriptorsByType.keys()],
        // The Area's Overlays render deferred (`PhiCmsOverlayRenderer`), so their Controllers do too.
        excludedOverlayIds: new Set(filteredLayoutTree.overlays
          .filter(isPhiCmsOverlayDeferredWhenClosed)
          .map((overlay) => overlay.id)),
      })
    : null;
  const controllerDefinitionsByType = registeredControllerSettings
    ? await resolvePhiRuntimeControllerDefinitions({
        catalog: cmsBridge.runtimeModuleCatalog,
        moduleSet: runtimeModuleScope.moduleSet,
        settings: registeredControllerSettings,
      })
    : new Map();

  return { registeredControllerSettings, controllerDefinitionsByType };
});

type PhiCmsAreaRenderScopeInput = {
  root: string;
  path?: string[];
  cmsBridge: PhiCmsSiteBridge;
};

function areaRenderScopePathKey(path: string[] | undefined) {
  return path?.length ? path.join(PATH_KEY_SEPARATOR) : "";
}

export async function loadPhiCmsAreaRenderControllers({ root, path, cmsBridge }: PhiCmsAreaRenderScopeInput) {
  return loadPhiCmsAreaRenderControllersCached(root, areaRenderScopePathKey(path), cmsBridge);
}

export async function loadPhiCmsAreaRenderScope({ root, path, cmsBridge }: PhiCmsAreaRenderScopeInput) {
  return loadPhiCmsAreaRenderScopeCached(root, areaRenderScopePathKey(path), cmsBridge);
}
