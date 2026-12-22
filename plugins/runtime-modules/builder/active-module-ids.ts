import { resolvePhiBuilderAreaAsCmsArea, type PhiBuilderAreaKey } from "../../../constants/cms-areas";
import type { PhiRuntimeModuleDefinition, PhiRuntimeModuleId } from "../contracts";
import { resolvePhiRuntimeAreaDefinition } from "../area-definitions";
import { listPhiAlwaysActiveRuntimeModuleIds, resolvePhiRuntimeModuleIdsForArea } from "../settings";

/** The Modules an Area runs with this selection: its base, the platform, the always-active and the selected ones. */
export function resolvePhiBuilderActiveModuleIds(
  area: PhiBuilderAreaKey,
  selectedModuleIds: readonly PhiRuntimeModuleId[] | null | undefined,
  definitions: readonly PhiRuntimeModuleDefinition[],
): Set<PhiRuntimeModuleId> {
  return new Set<PhiRuntimeModuleId>([
    resolvePhiRuntimeAreaDefinition(resolvePhiBuilderAreaAsCmsArea(area)).baseModuleId,
    ...definitions
      .filter((definition) => definition.kind === "platform")
      .map((definition) => definition.moduleId),
    ...listPhiAlwaysActiveRuntimeModuleIds(area, definitions),
    ...resolvePhiRuntimeModuleIdsForArea(area, selectedModuleIds, definitions),
  ]);
}
