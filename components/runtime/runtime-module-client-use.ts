import type { PhiResolvedCmsRenderableTree } from "../../types/cms";
import type {
  PhiResolvedRuntimeModuleSet,
  PhiRuntimeControllerSetting,
  PhiRuntimeModuleId,
} from "../../types/cms-plugins";
import { phiPaymentCheckoutAdapterModuleId } from "../../types/payments";
import { treeNamesPhiRuntimeModule } from "./runtime-module-names";

/**
 * The Modules whose Client half a rendered scope needs: the Area's shell, or one Page.
 *
 * Read on the server per render and handed to `PhiRuntimeModuleClientDoors`, which opens the doors of the
 * installed packages among them -- so a Module's Client code loads where a Page uses it and nowhere else
 * (MODULES.md, "Client code loads only where the Page uses the Module"). A Module is used when
 * - a tree of the scope names it (`treeNamesPhiRuntimeModule`): its Widgets and Layouts, Overlays
 *   included, routes and condition requests to its Controller, its Providers, Forms and renderers;
 * - the scope mounts its Controller, whoever asked for it;
 * - a node of the scope needs its UI provider (the registry's `uiProviderModuleIds`);
 * - it declares Calendar adapters or media sources. Those resolve by key wherever a date or a Media
 *   picker renders, which no tree states, so their Modules' doors open with every scope;
 * - it declares payment checkout adapters, which the order page of a payment provider asks for by Module id and
 *   key, again with no tree naming the Module.
 */
export function collectPhiRuntimeModuleClientUse({
  trees,
  moduleSet,
  controllerSettings = [],
  uiProviderModuleIds,
}: {
  trees: readonly PhiResolvedCmsRenderableTree[];
  moduleSet: Pick<
    PhiResolvedRuntimeModuleSet,
    "activeModuleIds" | "ownerModuleIdByControllerType" | "calendarAdapterDescriptorsByKey" | "mediaSourceDescriptorsByKey" | "paymentCheckoutAdapterDescriptorsById"
  >;
  controllerSettings?: readonly Pick<PhiRuntimeControllerSetting, "type">[] | null;
  uiProviderModuleIds?: ReadonlySet<PhiRuntimeModuleId> | null;
}): PhiRuntimeModuleId[] {
  const used = new Set<PhiRuntimeModuleId>();
  for (const moduleId of moduleSet.activeModuleIds) {
    if (trees.some((tree) => treeNamesPhiRuntimeModule(tree, moduleId))) used.add(moduleId);
  }
  for (const setting of controllerSettings ?? []) {
    const owner = moduleSet.ownerModuleIdByControllerType.get(setting.type);
    if (owner) used.add(owner);
  }
  for (const moduleId of uiProviderModuleIds ?? []) used.add(moduleId);
  for (const descriptor of moduleSet.calendarAdapterDescriptorsByKey.values()) used.add(descriptor.ownerModuleId);
  for (const id of moduleSet.paymentCheckoutAdapterDescriptorsById.keys()) used.add(phiPaymentCheckoutAdapterModuleId(id));
  for (const descriptor of moduleSet.mediaSourceDescriptorsByKey.values()) used.add(descriptor.ownerModuleId);
  return [...used].filter((moduleId) => moduleSet.activeModuleIds.has(moduleId)).sort();
}
