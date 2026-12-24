import "server-only";

import { cache } from "react";

import type { PhiCmsSiteBridge, PhiRuntimeControllerSetting } from "../../types/cms-plugins";
import {
  resolvePhiCmsAreaRuntimeModuleScope,
  resolvePhiCmsTreeRuntimeRegistry,
} from "./phi-cms-runtime-registry";
import { loadPhiCmsRootRequest } from "../../server-helpers/cms-root";
import { materializePhiRuntimeControllerSettings } from "../runtime/runtime-controller-materialization";
import {
  collectPhiCmsAreaClientUse,
  selectPhiCmsAreaShellControllerSettings,
  splitPhiCmsAreaShellTree,
} from "./phi-cms-area-shell-use";
import { isStoredPhiCmsOverlayDeferredWhenClosed } from "../../types/cms-overlay-stored-config";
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
   * The `area` Controllers this Area runs: on every Page the ones its Overlays and its own settings use,
   * and where the shell is drawn also the ones its Regions use (`phi-cms-area-shell-use.ts`). A Page reads
   * the same answer to know which it configures and which it mounts itself (`phi-cms-page-render-scope.tsx`).
   */
  const areaControllerSettingsByMount = selectPhiCmsAreaShellControllerSettings({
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
    /** What runs around a Page in the shell: the Area's own `area` Controllers and its shell's. */
    areaRunControllerSettings: areaControllerSettingsByMount.all,
    /** What runs around the landing page, which draws no shell: the Area's own alone. */
    areaWideControllerSettings: areaControllerSettingsByMount.area,
  };
});

/**
 * The Controllers the Area's own render mounts, the code that runs them, and the Client doors around them.
 *
 * Kept apart from the scope above because only the Layouts that draw the Area need them. An Overlay
 * opened later asks for the same scope from a request of its own and mounts its own Controllers; it
 * would otherwise load every Area Controller's module to throw the result away.
 *
 * Worked out once for the whole tree, as before, and then split by where each one mounts: `area` in the
 * boundary, on every Page, and `shell` with the Regions that use it, only where the shell is drawn
 * (`phi-cms-area-shell-use.ts`). A setting both parts ask for is the boundary's.
 */
const loadPhiCmsAreaRenderControllersCached = cache(async function loadPhiCmsAreaRenderControllersCached(
  root: string,
  pathKey: string,
  cmsBridge: PhiCmsSiteBridge,
) {
  const { filteredLayoutTree, runtimeModuleScope, runtimeRegistry, areaRunControllerSettings, areaWideControllerSettings } =
    await loadPhiCmsAreaRenderScopeCached(root, pathKey, cmsBridge);
  const materialize = (
    tree: NonNullable<typeof filteredLayoutTree>,
    baseSettings: typeof areaRunControllerSettings,
  ) => materializePhiRuntimeControllerSettings({
    tree,
    ownerMountScope: "area",
    widgetPluginsByType: runtimeModuleScope.widgetDefinitionsByType,
    baseSettings,
    activeControllerTypes: [...runtimeModuleScope.moduleSet.controllerDescriptorsByType.keys()],
    // The Area's Overlays render deferred (`PhiCmsOverlayRenderer`), so their Controllers do too.
    excludedOverlayIds: new Set(tree.overlays
      .filter(isStoredPhiCmsOverlayDeferredWhenClosed)
      .map((overlay) => overlay.id)),
  });
  const registeredControllerSettings = filteredLayoutTree
    ? materialize(filteredLayoutTree, areaRunControllerSettings)
    : null;
  const areaSettingKeys = new Set(filteredLayoutTree
    ? materialize(splitPhiCmsAreaShellTree(filteredLayoutTree).area, areaWideControllerSettings).map(controllerSettingKey)
    : []);
  const areaControllerSettings = registeredControllerSettings
    ?.filter((setting) => areaSettingKeys.has(controllerSettingKey(setting))) ?? [];
  const shellControllerSettings = registeredControllerSettings
    ?.filter((setting) => !areaSettingKeys.has(controllerSettingKey(setting))) ?? [];
  const controllerDefinitionsByType = registeredControllerSettings
    ? await resolvePhiRuntimeControllerDefinitions({
        catalog: cmsBridge.runtimeModuleCatalog,
        moduleSet: runtimeModuleScope.moduleSet,
        settings: registeredControllerSettings,
      })
    : new Map();
  const clientModuleIds = collectPhiCmsAreaClientUse({
    tree: filteredLayoutTree,
    moduleSet: runtimeModuleScope.moduleSet,
    areaControllerSettings,
    shellControllerSettings,
    uiProviderModuleIds: runtimeRegistry.uiProviderModuleIds,
  });

  return {
    /** Mounted by the boundary, on every Page of the Area; the doors it opens around the whole Area. */
    area: { controllerSettings: areaControllerSettings, clientModuleIds: clientModuleIds.area },
    /** Mounted by the shell where it is drawn; the doors it opens beyond the boundary's. */
    shell: { controllerSettings: shellControllerSettings, clientModuleIds: clientModuleIds.shell },
    controllerDefinitionsByType,
  };
});

function controllerSettingKey(setting: Pick<PhiRuntimeControllerSetting, "type" | "instanceKey" | "mountScope">) {
  return `${setting.mountScope}:${setting.type}:${setting.instanceKey}`;
}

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

/**
 * The `area` Controllers running around a Page, which it configures rather than mounts.
 *
 * The Area's root is the landing page and is drawn without the shell (`chrome: "none"`,
 * `next/area-route.tsx`), so around it run only the Area's own; every other Page stands in the shell and
 * has the shell's as well. A Page given no path segments is the root: that is how both branches are cut.
 */
export function readPhiCmsAreaControllersAroundPage(
  scope: Pick<Awaited<ReturnType<typeof loadPhiCmsAreaRenderScope>>, "areaRunControllerSettings" | "areaWideControllerSettings">,
  path: readonly string[] | undefined,
) {
  return path?.length ? scope.areaRunControllerSettings : scope.areaWideControllerSettings;
}
