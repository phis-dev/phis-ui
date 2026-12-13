import type { PhiCmsAreaKey } from "../../../constants/cms-areas";
import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";

/**
 * The Providers a binding in this Area's Pages may choose (owner, 2026-12-13).
 *
 * A `record` Provider whose record is the viewer's own (`record.audience: "viewer"`) is read only in a
 * signed-in Area, so a Public Page is not offered one: bound there it would draw nothing live and an
 * error card in the Builder (`resolvePhiRecordSource`). Every other Provider is offered as before.
 */
export function filterPhiBuilderAreaDataProviders(
  descriptors: readonly PhiRuntimeModuleDataProviderDescriptor[],
  area: PhiCmsAreaKey,
): readonly PhiRuntimeModuleDataProviderDescriptor[] {
  if (area !== "public") {
    return descriptors;
  }
  return descriptors.filter((descriptor) => descriptor.kind !== "record" || descriptor.record?.audience !== "viewer");
}
