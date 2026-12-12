import type { PhiCmsRuntimeRenderRegistry } from "../../types/cms-plugins";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import { PHI_CORE_SERVER_PROVIDER_ID, type PhiAddonMediaLimits } from "../../types/server-capabilities";

/**
 * The Media limits a Form's Media fields apply: those of the Add-on the Form's own Module is bound to
 * (its server binding's `providerId`), as the capability snapshot hands them on from the Add-on's
 * manifest (`PhiCapabilityProvider.media`). The Form's Module and not the field's: the `media-asset`
 * field belongs to the Media library and stands in Forms of any Module, and what it may take is the
 * question of whoever stores the Form's value. `undefined` for a Core-bound Module, an Add-on that states
 * none, and wherever there is no snapshot.
 */
export function resolvePhiFormMediaLimits(
  registry: Pick<PhiCmsRuntimeRenderRegistry, "runtimeModuleCatalog" | "serverCapabilities">,
  ownerModuleId: PhiRuntimeModuleId,
): PhiAddonMediaLimits | undefined {
  const providerId = registry.runtimeModuleCatalog.get(ownerModuleId)?.definition.serverBinding.providerId;
  if (!providerId) return undefined;
  return registry.serverCapabilities?.providers.find((provider) => provider.providerId === providerId)?.media;
}

/**
 * The Add-on a Form belongs to: the `providerId` of its own Module's server binding where that is an
 * Add-on's, `undefined` for a Core-bound Module. The Form's Module decides, as for Media limits: a field
 * of a Core type stands in Forms of any Module and cannot know whose it is. Add-on ids and provider ids
 * are one name.
 */
export function resolvePhiFormAddonId(
  registry: Pick<PhiCmsRuntimeRenderRegistry, "runtimeModuleCatalog">,
  ownerModuleId: PhiRuntimeModuleId,
): string | undefined {
  const providerId = registry.runtimeModuleCatalog.get(ownerModuleId)?.definition.serverBinding.providerId;
  return providerId && providerId !== PHI_CORE_SERVER_PROVIDER_ID ? providerId : undefined;
}
