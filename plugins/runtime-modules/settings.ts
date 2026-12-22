import {
  isPhiCmsAreaKey,
  type PhiCmsAreaKey,
} from "../../constants/cms-areas";
import { PhiMediaKind } from "../../constants/media";
import {
  PHI_DECLARABLE_MEDIA_SPACE_KINDS,
  type PhiDeclarableMediaSpaceKind,
  type PhiMediaKindValue,
} from "../../types/media";
import { PHIS_DECLARABLE_THREAD_KINDS } from "../../constants/threads";
import type { PhisDeclarableThreadKind } from "../../types/threads";
import type { PhiDeclaredModuleSeed } from "../../types/seed";
import type { PhiRuntimeModuleDefinition, PhiRuntimeModuleId } from "./contracts";
import { isPhiRuntimeAreaBaseModuleId } from "./area-definitions";
import { isPhiRuntimeModuleId } from "../../constants/module-identity";
import { logRuntimeEvent } from "../../net/log";

export function readPhiRuntimeModuleIds(value: unknown): PhiRuntimeModuleId[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const moduleIds = value.map((candidate, index) => {
    // The one reading of a Module id (`constants/module-identity.ts`): a bare `<package>/<key>` used to
    // pass here and fail in the catalog, which read the marker this did not ask for.
    if (!isPhiRuntimeModuleId(candidate)) {
      throw new Error(`runtimeModules[${index}] must be a namespaced module id.`);
    }
    return candidate;
  });
  const uniqueModuleIds = new Set(moduleIds);
  if (uniqueModuleIds.size !== moduleIds.length) {
    throw new Error("runtimeModules must not contain duplicate module ids.");
  }

  return moduleIds;
}

/**
 * Whether a Site chooses this Module per Area, or it is active without being chosen.
 *
 * Three kinds of Module are locked: the Platform Module, an Area's Base Module, and a Module declared
 * `activation: "always"`. None of them is ever part of a stored selection -- each is added where the
 * active set is built -- so this is the one question every reader and writer of a selection asks.
 */
export function isPhiRuntimeModuleSelectable(
  definition: Pick<PhiRuntimeModuleDefinition, "moduleId" | "kind" | "activation">,
) {
  return (
    definition.kind === "module" &&
    definition.activation !== "always" &&
    !isPhiRuntimeAreaBaseModuleId(definition.moduleId)
  );
}

/**
 * The Modules declared `activation: "always"` that are active in an Area: every one eligible for it.
 *
 * In catalog order, so the active set a render builds is the same on every request. Whether its server
 * part is there is not answered here; the callers that build an active set ask that of every Module
 * they add, selected or not.
 */
export function listPhiAlwaysActiveRuntimeModuleIds(
  area: string,
  moduleDefinitions: Iterable<Pick<PhiRuntimeModuleDefinition, "moduleId" | "activation" | "eligibleAreas">>,
): PhiRuntimeModuleId[] {
  const cmsArea = resolveSelectionArea(area);
  const moduleIds: PhiRuntimeModuleId[] = [];
  for (const definition of moduleDefinitions) {
    if (definition.activation === "always" && definition.eligibleAreas.includes(cmsArea)) {
      moduleIds.push(definition.moduleId);
    }
  }
  return moduleIds;
}

function resolveSelectionArea(area: string): PhiCmsAreaKey {
  const cmsArea = area === "public" ? "public" : area;
  if (!isPhiCmsAreaKey(cmsArea)) {
    throw new Error(`Unknown Area "${area}".`);
  }
  return cmsArea;
}

export function assertPhiRuntimeModuleIdsAllowedForArea(
  area: string,
  moduleIds: readonly PhiRuntimeModuleId[],
  moduleDefinitions: readonly PhiRuntimeModuleDefinition[],
) {
  const cmsArea = resolveSelectionArea(area);
  const definitionsById = new Map(
    moduleDefinitions.map((definition) => [definition.moduleId, definition] as const),
  );
  for (const moduleId of moduleIds) {
    const definition = definitionsById.get(moduleId);
    if (!definition) {
      throw new Error(`Runtime module "${moduleId}" is not installed.`);
    }
    if (!definition.eligibleAreas.includes(cmsArea)) {
      throw new Error(
        `Runtime module "${moduleId}" is not eligible for Area "${cmsArea}".`,
      );
    }
    if (!isPhiRuntimeModuleSelectable(definition)) {
      throw new Error(`Locked runtime module "${moduleId}" must not be persisted in Area settings.`);
    }
  }

  const authUiProviderModuleIds = moduleIds.filter(
    (moduleId) => definitionsById.get(moduleId)?.authUiProvider != null,
  );
  if (authUiProviderModuleIds.length > 1) {
    throw new Error(
      `Area "${cmsArea}" must not activate more than one Auth UI provider: ${authUiProviderModuleIds.join(", ")}.`,
    );
  }
}

export function resolvePhiAuthUiProviderModuleId(
  moduleIds: readonly PhiRuntimeModuleId[],
  moduleDefinitions: readonly PhiRuntimeModuleDefinition[],
): PhiRuntimeModuleId | null {
  const selected = new Set(moduleIds);
  return moduleDefinitions.find(
    (definition) => selected.has(definition.moduleId) && definition.authUiProvider != null,
  )?.moduleId ?? null;
}

/** Why a stored Module id is not part of the selection this build can serve. */
export type PhiUnresolvedRuntimeModuleReason = "not-installed" | "ineligible" | "locked";

export type PhiRuntimeModuleSelectionReading = {
  moduleIds: PhiRuntimeModuleId[];
  unresolved: { moduleId: PhiRuntimeModuleId; reason: PhiUnresolvedRuntimeModuleReason }[];
};

/**
 * The Modules an Area activates, as far as this build can serve them.
 *
 * A stored selection and an installed set are allowed to disagree, and they do so routinely: a deploy
 * updates the configuration before the new build is rolled out, a rollback puts an older build under a
 * newer configuration, and an operator removes a package a Site still names. None of those is a reason
 * to stop answering -- the Area would go down over a Module that was optional in the first place.
 *
 * So the read drops what it cannot serve and says which ids it dropped; the caller decides whether that
 * is worth a line in the log or a row in the Builder. Refusing stays where it belongs, on the write:
 * `assertPhiRuntimeModuleIdsAllowedForArea` is what a Builder save still goes through, so nothing
 * unresolvable is ever written back.
 *
 * The Area's own Base Module, the Platform Module and a Module declared `activation: "always"` are not
 * part of this at all. They are implicit and added where the active set is built
 * (`listPhiAlwaysActiveRuntimeModuleIds` for the last); a build missing a Base or the Platform Module
 * cannot serve the Area, and that is a failure rather than a selection to trim.
 */
export function readPhiRuntimeModuleIdsForArea(
  area: string,
  moduleIds: readonly PhiRuntimeModuleId[] | null | undefined,
  moduleDefinitions: readonly PhiRuntimeModuleDefinition[],
): PhiRuntimeModuleSelectionReading {
  const cmsArea = resolveSelectionArea(area);
  const definitionsById = new Map(
    moduleDefinitions.map((definition) => [definition.moduleId, definition] as const),
  );
  const reading: PhiRuntimeModuleSelectionReading = { moduleIds: [], unresolved: [] };

  for (const moduleId of [...new Set(moduleIds ?? [])]) {
    const definition = definitionsById.get(moduleId);
    if (!definition) {
      reading.unresolved.push({ moduleId, reason: "not-installed" });
      continue;
    }
    if (!definition.eligibleAreas.includes(cmsArea)) {
      reading.unresolved.push({ moduleId, reason: "ineligible" });
      continue;
    }
    if (!isPhiRuntimeModuleSelectable(definition)) {
      reading.unresolved.push({ moduleId, reason: "locked" });
      continue;
    }
    reading.moduleIds.push(moduleId);
  }

  return reading;
}

const reportedUnresolvedSelections = new Set<string>();

/**
 * The stored selection, cut to what this build can serve.
 *
 * The tolerant reader, for a selection that was written by an earlier build or another Site: a Module
 * that is gone, ineligible or locked is left out and named in the log, and the Builder shows it as an
 * unresolved row ("Not in this build") until the next save drops it. Writes go through
 * `assertPhiRuntimeModuleIdsAllowedForArea`, which refuses the same cases outright -- a selection may
 * be read past what it names, never written past it (MODULES.md, "Module selection"). The log names an
 * unresolved selection once per process: one page request reads it several times.
 */
export function resolvePhiRuntimeModuleIdsForArea(
  area: string,
  moduleIds: readonly PhiRuntimeModuleId[] | null | undefined,
  moduleDefinitions: readonly PhiRuntimeModuleDefinition[],
): PhiRuntimeModuleId[] {
  const reading = readPhiRuntimeModuleIdsForArea(area, moduleIds, moduleDefinitions);
  const reportKey = reading.unresolved.length > 0 ? JSON.stringify([area, reading.unresolved]) : null;
  if (reportKey && !reportedUnresolvedSelections.has(reportKey)) {
    reportedUnresolvedSelections.add(reportKey);
    logRuntimeEvent("warn", "runtime_modules.selection.unresolved", {
      message: "Stored Module selection names Modules this build cannot serve.",
      area,
      meta: { unresolved: reading.unresolved },
    });
  }
  return reading.moduleIds;
}

export type PhiDeclaredMediaSpaces = {
  [Kind in PhiDeclarableMediaSpaceKind]?: { kinds: PhiMediaKindValue[] };
};

/** Declaration order, so an unchanged selection serializes byte-identically. */
const PHI_MEDIA_KIND_ORDER = Object.values(PhiMediaKind) as readonly PhiMediaKindValue[];

/**
 * Derives the Media Spaces an Area needs from the Modules it activates, and what may go in them.
 *
 * Availability is a capability, not a quota, and it belongs to the Modules that need it. This is the
 * only place the derivation happens: the result travels with the Area preset, and the control plane
 * materializes the Site-wide availability as the union across published Areas. Ordering follows the
 * declarable list rather than module order so an unchanged selection serializes byte-identically.
 *
 * Content kinds union the same way availability does, and for the same reason: two Modules sharing a
 * Space each need what they declared, so the Space holds both. A Space kind present with an empty
 * `kinds` is a Module that needs the Space without saying what for -- read as accepting nothing, which
 * is the safe reading of an omission and the one that makes a Module state its purpose.
 */
export function resolvePhiDeclaredMediaSpaces(
  moduleIds: readonly PhiRuntimeModuleId[],
  moduleDefinitions: readonly PhiRuntimeModuleDefinition[],
): PhiDeclaredMediaSpaces {
  const selected = new Set(moduleIds);
  const declared = new Map<PhiDeclarableMediaSpaceKind, Set<PhiMediaKindValue>>();
  for (const definition of moduleDefinitions) {
    if (!selected.has(definition.moduleId)) {
      continue;
    }
    for (const spaceKind of PHI_DECLARABLE_MEDIA_SPACE_KINDS) {
      const declaration = definition.mediaSpaces?.[spaceKind];
      if (!declaration) {
        continue;
      }
      const contentKinds = declared.get(spaceKind) ?? new Set<PhiMediaKindValue>();
      for (const contentKind of declaration.kinds) {
        contentKinds.add(contentKind);
      }
      declared.set(spaceKind, contentKinds);
    }
  }

  const resolved: PhiDeclaredMediaSpaces = {};
  for (const spaceKind of PHI_DECLARABLE_MEDIA_SPACE_KINDS) {
    const contentKinds = declared.get(spaceKind);
    if (!contentKinds) {
      continue;
    }
    resolved[spaceKind] = { kinds: PHI_MEDIA_KIND_ORDER.filter((kind) => contentKinds.has(kind)) };
  }
  return resolved;
}

/**
 * Derives which kinds of conversation an Area's Modules need, the way it derives their Media Spaces.
 *
 * Same shape, same reasoning, and deliberately the same place: availability is a capability the Modules
 * need, the result travels with the Area preset, and the control plane materializes the Site-wide
 * availability as the union across published Areas. A Site that activates a Support Module gains Support
 * threads; deactivating it hides them and deletes nothing.
 *
 * Ordering follows the declarable list rather than module order, so an unchanged selection serializes
 * byte-identically and a save that changed nothing is a save the Area does not record.
 */
export function resolvePhiDeclaredThreadKinds(
  moduleIds: readonly PhiRuntimeModuleId[],
  moduleDefinitions: readonly PhiRuntimeModuleDefinition[],
): PhisDeclarableThreadKind[] {
  const selected = new Set(moduleIds);
  const declared = new Set<PhisDeclarableThreadKind>();
  for (const definition of moduleDefinitions) {
    if (!selected.has(definition.moduleId)) {
      continue;
    }
    for (const kind of definition.threadKinds ?? []) {
      declared.add(kind);
    }
  }
  return PHIS_DECLARABLE_THREAD_KINDS.filter((kind) => declared.has(kind));
}

/**
 * Collects the rows an Area's Modules need a Site to have, and keeps them apart by Module.
 *
 * Not a union, which is the whole difference from the two above. Availability is one answer the Site
 * arrives at from all its Modules together; a seed is each Module's own list of rows, and merging them
 * would lose the two things the materialization needs. It needs the Module id, because a group records
 * who asked for it and a Module must not be able to claim another's. And it needs the grouping, because
 * a queue names its group by key rather than by an id that does not exist yet, and that key is only
 * meaningful inside the declaration it came from.
 *
 * A Module declaring nothing contributes nothing, and ordering is by Module id so that an unchanged
 * selection serializes byte-identically and a save that changed nothing is not recorded as a change.
 */
export function resolvePhiDeclaredSeeds(
  moduleIds: readonly PhiRuntimeModuleId[],
  moduleDefinitions: readonly PhiRuntimeModuleDefinition[],
): PhiDeclaredModuleSeed[] {
  const selected = new Set(moduleIds);
  const seeds: PhiDeclaredModuleSeed[] = [];
  for (const definition of moduleDefinitions) {
    const seed = definition.seed;
    if (!selected.has(definition.moduleId) || !seed) {
      continue;
    }
    const declared: PhiDeclaredModuleSeed = { moduleId: definition.moduleId };
    if (seed.groups?.length) declared.groups = seed.groups;
    if (seed.supportQueues?.length) declared.supportQueues = seed.supportQueues;
    if (seed.supportTicketTypes?.length) declared.supportTicketTypes = seed.supportTicketTypes;
    // A `seed: {}` is a Module that declares nothing, not a Module that declares emptiness.
    if (Object.keys(declared).length > 1) {
      seeds.push(declared);
    }
  }
  return seeds.sort((left, right) => left.moduleId.localeCompare(right.moduleId));
}
