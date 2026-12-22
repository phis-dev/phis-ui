"use client";

import { useMemo, type ReactNode } from "react";

import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import {
  PHI_BUILDER_MODULES_TABLE_FILTER_KEYS,
  PHI_BUILDER_RUNTIME_DATA_PROVIDER_DESCRIPTORS,
} from "../../../../plugins/runtime-modules/builder/data-providers";
import {
  isPhiBuilderAreaKey,
  isPhiCmsAreaKey,
  PHI_CMS_AREA_KEYS,
  type PhiCmsAreaKey,
} from "../../../../constants/cms-areas";
import { readPhiRuntimeModuleCategory } from "../../../../constants/runtime-module-categories";
import type { PhiRuntimeModuleDefinition, PhiRuntimeModuleId } from "../../../../types";
import { resolvePhiRuntimeAreaDefinition } from "../../area-definitions";
import { applyPhiBuilderRuntimeModuleSelectionChanges } from "../runtime-module-selection";
import {
  answerPhiBuilderPublicRouteCollision,
  openPhiBuilderModuleDeactivationRequest,
  openPhiBuilderPublicRouteCollisionRequest,
  getPhiDeveloperBuilderStateSnapshot,
  usePhiDeveloperBuilderStateValue,
} from "../developer-workspace-store";
import { loadPhiBuilderModuleBlockUsage } from "../module-usage-client";
import type { PhiBuilderModuleUsageEntry } from "../developer-workspace-types";
import { resolvePhiBuilderPublicRouteCollisionAnswers } from "../public-route-collisions";
import { findPhiBuilderSitePageOnModulePackagePath } from "../page-address-rule";
import { loadPhiBuilderPersistedPageCatalog } from "../page-catalog-client";
import type {
  PhiDeveloperBuilderArea,
  PhiDeveloperBuilderWorkspaceState,
} from "../developer-workspace-types";
import {
  PhiTableProviderClient,
  type PhiTableProviderRegistration,
} from "../../../../components/widgets/client/shared/phi-table-provider";
import {
  queryPhiStaticTableResource,
} from "../../../../components/widgets/client/shared/phi-static-table-provider";
import type {
  PhiTableProviderMutationRequest,
  PhiTableProviderMutationResult,
  PhiTableProviderQueryRequest,
} from "../../../../types/table-widget";

const RESOURCE_KEY = "modules";
const DETAIL_RESOURCE_KEY = "moduleDetail";
const PUBLIC_ROUTES_RESOURCE_KEY = "publicRouteCollisions";
const MODULE_USAGE_RESOURCE_KEY = "moduleUsage";

/**
 * The site's installed Modules, as table rows -- one row per Module, across every Area at once.
 *
 * The Platform Module is left out entirely: it is the one Module that is never a choice, so a row for
 * it would only ever be a switch nobody may touch. Everything else is a row regardless of which Areas
 * it serves: the row's switch answers "does this Module run anywhere", and one `area_*` cell per
 * eligible Area answers "where exactly". An Area the Module cannot carry holds `null` there, which the
 * cell renders as nothing at all.
 *
 * Both table filters narrow which rows are listed and never what a cell means: `area` keeps the Modules
 * eligible for one Area, `showFoundation` switches between the two halves of the catalog -- the Modules
 * the site is built out of, which carry the Areas themselves and which taking away leaves it unable to
 * be administered at all, and everything else, which is what a site actually chooses. It switches
 * rather than adds, because the two halves are read for different reasons: one list is the scaffolding
 * somebody is looking up, the other is the set of decisions somebody came here to make, and a switch
 * that only grew the first list left the decisions buried in it. It starts off, on the choices.
 */
function readAreaLabels(params: Record<string, unknown> | undefined) {
  const candidate = params?.areaLabels;
  if (candidate == null || typeof candidate !== "object") {
    return null;
  }
  return candidate as Record<string, string>;
}

/**
 * Whether the Module runs in an Area it is eligible for. A Module declared `activation: "always"` does
 * without being in the Area's selection, the way a Base Module does in its own Area.
 */
function isModuleActiveInArea(
  state: Pick<PhiDeveloperBuilderWorkspaceState, "runtimeModuleIdsByArea">,
  definition: Pick<PhiRuntimeModuleDefinition, "moduleId" | "activation">,
  cmsArea: PhiCmsAreaKey,
) {
  if (definition.activation === "always") {
    return true;
  }
  if (!isPhiBuilderAreaKey(cmsArea)) {
    return false;
  }
  return (state.runtimeModuleIdsByArea[cmsArea] ?? []).includes(definition.moduleId);
}

type PhiRuntimeModulesTableView = {
  areaFilter: PhiCmsAreaKey | null;
  showFoundation: boolean;
};

function readRuntimeModulesTableView(query: PhiTableProviderQueryRequest["query"]) {
  const filters = { ...(query.filters ?? {}) };
  const areaValue = filters[PHI_BUILDER_MODULES_TABLE_FILTER_KEYS.area];
  const showFoundationValue = filters[PHI_BUILDER_MODULES_TABLE_FILTER_KEYS.showFoundation];
  delete filters[PHI_BUILDER_MODULES_TABLE_FILTER_KEYS.area];
  delete filters[PHI_BUILDER_MODULES_TABLE_FILTER_KEYS.showFoundation];
  return {
    view: {
      areaFilter: typeof areaValue === "string" && isPhiCmsAreaKey(areaValue) ? areaValue : null,
      showFoundation: showFoundationValue === true,
    } satisfies PhiRuntimeModulesTableView,
    query: { ...query, filters },
  };
}

function resolveModuleBaseAreaKey(moduleId: string): PhiCmsAreaKey | null {
  for (const areaKey of PHI_CMS_AREA_KEYS) {
    if (resolvePhiRuntimeAreaDefinition(areaKey).baseModuleId === moduleId) {
      return areaKey;
    }
  }
  return null;
}

export function buildRuntimeModuleRows(
  state: PhiDeveloperBuilderWorkspaceState,
  categoryLabels: Record<string, string> | null,
  view: PhiRuntimeModulesTableView,
  serverUnavailableLabels: { category: string; hint: string } | null,
) {
  return state.runtimeModuleDefinitions
    .filter((definition) =>
      definition.kind !== "platform" &&
      (view.areaFilter == null || definition.eligibleAreas.includes(view.areaFilter)) &&
      (readPhiRuntimeModuleCategory(definition.category) === "foundation") === view.showFoundation)
    .map((definition) => {
      /*
       * Installed, and its server half is not there: it runs in no Area whatever is selected, so the row
       * says why and offers nothing to switch -- the selection stays as it is and takes effect the day
       * the server provides what is missing.
       */
      const unavailable = state.serverUnavailableModules?.[definition.moduleId];
      if (unavailable) {
        return {
          moduleId: definition.moduleId,
          active: false,
          locked: true,
          icon: definition.icon ?? (definition.iconFamily ? `@phis/ui/widgets:${definition.iconFamily}` : ""),
          title: definition.title,
          description: (serverUnavailableLabels?.hint ??
            "The server does not provide what this Module needs (%1), so it runs in no Area.")
            .replaceAll("%1", unavailable.missingCapabilities.join(", ") || unavailable.diagnosticCode),
          category: serverUnavailableLabels?.category ?? "Server part missing",
          isBaseModule: false,
          alwaysActive: false,
          baseAreaKey: null,
          ...Object.fromEntries(PHI_CMS_AREA_KEYS.map((areaKey) => [`area_${areaKey}`, null])),
        };
      }
      const baseAreaKey = resolveModuleBaseAreaKey(definition.moduleId);
      const activeAreas = PHI_CMS_AREA_KEYS.filter((areaKey) =>
        definition.eligibleAreas.includes(areaKey) &&
        (areaKey === baseAreaKey || isModuleActiveInArea(state, definition, areaKey)));
      return {
        moduleId: definition.moduleId,
        // "Runs anywhere": a base Module always does (its own Area never lets go of it), which is
        // exactly why its switch is locked -- the checkboxes carry the per-Area choice that remains.
        // A Module declared `activation: "always"` runs in every Area it is eligible for and leaves
        // no choice at all.
        active: activeAreas.length > 0,
        locked: baseAreaKey != null || definition.activation === "always",
        icon: definition.icon ?? (definition.iconFamily ? `@phis/ui/widgets:${definition.iconFamily}` : ""),
        title: definition.title,
        description: definition.description,
        category: categoryLabels?.[readPhiRuntimeModuleCategory(definition.category)] ?? definition.category,
        isBaseModule: baseAreaKey != null,
        // Its Area checkboxes hold no choice either: they show where it runs, disabled as a Base module's own Area is.
        alwaysActive: definition.activation === "always",
        baseAreaKey,
        ...Object.fromEntries(PHI_CMS_AREA_KEYS.map((areaKey) => [
          `area_${areaKey}`,
          definition.eligibleAreas.includes(areaKey) ? activeAreas.includes(areaKey) : null,
        ])),
      };
    })
    /*
     * The Area Base Modules stand first, the rest alphabetically behind them.
     *
     * Not a rank -- nothing reads this order back (the selection is rebuilt from the catalog on every
     * save). It is the reading order of the foundation half: the rows whose switch is locked are the
     * ones nobody can act on, and a list that opens with them says where the choices begin.
     */
    .sort((left, right) =>
      Number(right.isBaseModule) - Number(left.isBaseModule) ||
      left.title.localeCompare(right.title, "en", { sensitivity: "base" }));
}

/**
 * A row for a Module this Site activates and this build does not have.
 *
 * Its Pages are gone from the catalog and its Widgets do not draw, which is what somebody noticed
 * before coming here -- so the row exists to answer why. It is inert: no switch, no checkbox, nothing
 * to flip, because there is no definition to flip anything against. The next save of this workspace
 * writes the selection without it, and the row says so rather than letting that happen quietly.
 *
 * It belongs to the choices half and not to the foundation one: whatever the missing Module was, the
 * site selected it, and a selection is a choice. There is also no definition left to read a category
 * off, so putting it anywhere else would be putting it there by guess.
 */
function buildUnresolvedRuntimeModuleRows(
  state: PhiDeveloperBuilderWorkspaceState,
  view: PhiRuntimeModulesTableView,
  labels: { missing: string; missingHint: string } | null,
) {
  if (view.showFoundation) {
    return [];
  }
  const installed = new Set(state.runtimeModuleDefinitions.map((definition) => definition.moduleId));
  const areas = view.areaFilter ? [view.areaFilter] : PHI_CMS_AREA_KEYS;
  const byModuleId = new Map<string, PhiCmsAreaKey[]>();

  for (const areaKey of areas) {
    if (!isPhiBuilderAreaKey(areaKey)) {
      continue;
    }
    for (const moduleId of state.unresolvedModuleIdsByArea?.[areaKey] ?? []) {
      if (installed.has(moduleId)) {
        continue;
      }
      byModuleId.set(moduleId, [...(byModuleId.get(moduleId) ?? []), areaKey]);
    }
  }

  return [...byModuleId.entries()].map(([moduleId, namedAreas]) => ({
    moduleId,
    active: false,
    locked: true,
    icon: "",
    title: moduleId,
    description: labels?.missingHint ?? "Not part of this build. The next save drops it from the Site.",
    category: labels?.missing ?? "Not in this build",
    isBaseModule: false,
    alwaysActive: false,
    baseAreaKey: null,
    ...Object.fromEntries(PHI_CMS_AREA_KEYS.map((areaKey) => [
      `area_${areaKey}`,
      // Absent rather than false: there is nothing to switch, and an empty cell says that.
      namedAreas.includes(areaKey) ? false : null,
    ])),
  }));
}

function areaLabelFor(areaKey: string, params: Record<string, unknown> | undefined) {
  return readAreaLabels(params)?.[areaKey] ?? areaKey;
}

function shellLabel(params: Record<string, unknown> | undefined) {
  return readLabelMap(params, "usageLabels")?.shell ?? "Area shell";
}

function signInLabel(params: Record<string, unknown> | undefined) {
  return readLabelMap(params, "usageLabels")?.signIn ??
    "Sign-in: nobody can sign in any more. " +
    "Run phis auth restore-preset --site <site key> to bring it back.";
}

/** What the Modules table says when a Module that brings its own shell is switched on over a stored one. */
export const PHI_BUILDER_SHELL_PROVIDER_NOTICE =
  "This Module brings its own Header and Footer. The saved structure stays and comes back when the Module is switched off.";

/**
 * The Module that already brings the shell of one of these Areas, if switching this one on there would
 * make it the second. One provider per Area (MODULES.md): the newcomer is refused with the holder named,
 * the way a Site Page on its package path refuses it (`package-path-taken`).
 */
export function findPhiBuilderShellProviderHolder(
  state: Pick<PhiDeveloperBuilderWorkspaceState, "runtimeModuleIdsByArea" | "runtimeModuleDefinitions" | "areaShellsByArea">,
  moduleId: PhiRuntimeModuleId,
  cmsAreas: readonly PhiCmsAreaKey[],
): { areaKey: PhiCmsAreaKey; holderModuleId: PhiRuntimeModuleId } | null {
  for (const areaKey of cmsAreas) {
    if (!isPhiBuilderAreaKey(areaKey)) continue;
    const providers = state.areaShellsByArea?.[areaKey]?.providerModuleIds ?? [];
    if (!providers.includes(moduleId)) continue;
    const holderModuleId = providers.find((candidate) => {
      if (candidate === moduleId) return false;
      const definition = state.runtimeModuleDefinitions.find((entry) => entry.moduleId === candidate);
      return definition != null && isModuleActiveInArea(state, definition, areaKey);
    });
    if (holderModuleId) return { areaKey, holderModuleId };
  }
  return null;
}

/**
 * Whether switching this Module on in these Areas puts its shell over a structure the Area stores for
 * another shell. Nothing is lost -- the structure is kept and applies again once the Module is off --
 * but what the Area looks like changes at once, so it is said.
 */
export function coversPhiBuilderStoredShellStructure(
  state: Pick<PhiDeveloperBuilderWorkspaceState, "areaShellsByArea">,
  moduleId: PhiRuntimeModuleId,
  cmsAreas: readonly PhiCmsAreaKey[],
) {
  return cmsAreas.some((areaKey) => {
    if (!isPhiBuilderAreaKey(areaKey)) return false;
    const shells = state.areaShellsByArea?.[areaKey];
    return shells != null &&
      shells.providerModuleIds.includes(moduleId) &&
      shells.storedSource != null &&
      shells.storedSource.ownerModuleId !== moduleId;
  });
}

/**
 * Whether switching this Module off in these Areas leaves Public with no Auth UI provider.
 *
 * Public is where signing in happens -- a staff Area sends an unauthenticated visitor to Public's
 * sign-in -- so its last provider going is the one change that locks everybody not already signed in
 * out. It stays allowed: AUTHENTICATION.md lets a Site run without Auth presentation, and
 * `phis auth restore-preset` is the way back. What it must not be is silent.
 */
export function leavesPublicWithoutSignIn(
  state: Pick<PhiDeveloperBuilderWorkspaceState, "runtimeModuleIdsByArea" | "runtimeModuleDefinitions">,
  definition: { moduleId: PhiRuntimeModuleId; authUiProvider?: unknown },
  cmsAreas: readonly PhiCmsAreaKey[],
) {
  if (definition.authUiProvider == null || !cmsAreas.includes("public")) {
    return false;
  }
  const publicModuleIds = state.runtimeModuleIdsByArea.public ?? [];
  if (!publicModuleIds.includes(definition.moduleId)) {
    return false;
  }
  const definitionsById = new Map(state.runtimeModuleDefinitions.map((entry) => [entry.moduleId, entry]));
  return !publicModuleIds.some((moduleId) =>
    moduleId !== definition.moduleId && definitionsById.get(moduleId)?.authUiProvider != null
  );
}

/**
 * The switch stays where it is when the Site could not say what the Module draws.
 *
 * The deactivation dialog's promise is "this is what you would stop drawing"; without the answer it
 * would have promised nothing is lost on no evidence (audit of 05.10.2026, B9/O10).
 */
function rejectUsageUnknown(error: unknown): PhiTableProviderMutationResult {
  return {
    status: "rejected",
    invalidation: "none",
    errorCode: "module-usage-unavailable",
    message: `Could not read what this Module draws on the Site: ${
      error instanceof Error && error.message ? error.message : "the request failed"
    }. Nothing was changed.`,
  };
}

function readServerUnavailableLabels(params: Record<string, unknown> | undefined) {
  const labels = readLabelMap(params, "serverUnavailableLabels");
  return labels?.category && labels.hint ? { category: labels.category, hint: labels.hint } : null;
}

function readMissingLabels(params: Record<string, unknown> | undefined) {
  const labels = readLabelMap(params, "missingLabels");
  return labels?.missing && labels.missingHint
    ? { missing: labels.missing, missingHint: labels.missingHint }
    : null;
}

function readLabelMap(params: Record<string, unknown> | undefined, key: string) {
  const candidate = params?.[key];
  if (candidate == null || typeof candidate !== "object") {
    return null;
  }
  return candidate as Record<string, string>;
}

/** Where a Module actually runs, as the Areas' own labels, for whoever is asking. */
function readRuntimeModuleActiveAreas(
  state: PhiDeveloperBuilderWorkspaceState,
  moduleId: string,
) {
  const definition = state.runtimeModuleDefinitions.find((candidate) => candidate.moduleId === moduleId);
  if (!definition) {
    return [];
  }
  const baseAreaKey = resolveModuleBaseAreaKey(definition.moduleId);
  return PHI_CMS_AREA_KEYS.filter((areaKey) =>
    definition.eligibleAreas.includes(areaKey) &&
    (areaKey === baseAreaKey || isModuleActiveInArea(state, definition, areaKey)));
}

function buildRuntimeModuleActiveAreasLabel(
  state: PhiDeveloperBuilderWorkspaceState,
  moduleId: string,
  areaLabels: Record<string, string> | null,
) {
  return readRuntimeModuleActiveAreas(state, moduleId)
    .map((areaKey) => areaLabels?.[areaKey] ?? areaKey)
    .join(", ");
}

/**
 * The detail rows for one Module, as field/value pairs.
 *
 * Only what the Module contract actually carries today: vendor, support link, manual and version are
 * declared nowhere yet, and a row promising them empty would read as a Module that failed to state them
 * rather than as a contract that has not grown them.
 *
 * Where the Module runs is not among them. Every row here answers "what is this Module", which is the
 * same answer on every Site that installed it; where it runs is what THIS Site decided, so it stands
 * under the list as its footer rather than inside it as its last line.
 */
function buildRuntimeModuleDetailRows(
  state: PhiDeveloperBuilderWorkspaceState,
  moduleId: string,
  areaLabels: Record<string, string> | null,
  detailLabels: Record<string, string> | null,
  categoryLabels: Record<string, string> | null,
) {
  const definition = state.runtimeModuleDefinitions.find((candidate) => candidate.moduleId === moduleId);
  if (!definition) {
    return [];
  }

  const baseAreaKey = resolveModuleBaseAreaKey(definition.moduleId);
  const label = (key: string, fallback: string) => detailLabels?.[key] ?? fallback;
  const yesNo = (value: boolean) =>
    value ? label("yes", "Yes") : label("no", "No");

  return [
    { key: "moduleId", label: label("moduleId", "Module id"), value: definition.moduleId },
    { key: "title", label: label("title", "Module"), value: definition.title },
    { key: "description", label: label("description", "Description"), value: definition.description },
    {
      key: "category",
      label: label("category", "Category"),
      value: categoryLabels?.[readPhiRuntimeModuleCategory(definition.category)] ?? definition.category,
    },
    {
      key: "eligibleAreas",
      label: label("eligibleAreas", "Eligible areas"),
      value: definition.eligibleAreas.map((areaKey) => areaLabels?.[areaKey] ?? areaKey).join(", "),
    },
    { key: "baseModule", label: label("baseModule", "Area Base module"), value: yesNo(baseAreaKey != null) },
  ];
}

export function PhiBuilderRuntimeModulesTableProviderClient({ children }: { children: ReactNode }) {
  /*
   * The three slices the rows are read from, and only those: subscribed to the whole state, every
   * selection renewed the registration and reloaded the table. `query` and `mutate` read the state when
   * they run -- which is also what a mutation has to do, since the answer it writes back is to the
   * selection as it stands then, not as it stood when the provider registered.
   */
  const runtimeModuleDefinitions = usePhiDeveloperBuilderStateValue((state) => state.runtimeModuleDefinitions);
  const runtimeModuleIdsByArea = usePhiDeveloperBuilderStateValue((state) => state.runtimeModuleIdsByArea);
  const unresolvedModuleIdsByArea = usePhiDeveloperBuilderStateValue((state) => state.unresolvedModuleIdsByArea);
  const serverUnavailableModules = usePhiDeveloperBuilderStateValue((state) => state.serverUnavailableModules);

  const registration = useMemo<PhiTableProviderRegistration>(() => {
    const descriptor = PHI_BUILDER_RUNTIME_DATA_PROVIDER_DESCRIPTORS.find((candidate) =>
      candidate.key === PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.runtimeModulesTable);
    const resources = descriptor?.kind === "table" ? descriptor.resources : [];
    const resourceDescriptor = resources.find((resource) => resource.resourceKey === RESOURCE_KEY);
    const detailResourceDescriptor = resources.find((resource) => resource.resourceKey === DETAIL_RESOURCE_KEY);
    const publicRoutesResourceDescriptor = resources.find(
      (resource) => resource.resourceKey === PUBLIC_ROUTES_RESOURCE_KEY,
    );
    const moduleUsageResourceDescriptor = resources.find(
      (resource) => resource.resourceKey === MODULE_USAGE_RESOURCE_KEY,
    );
    if (
      !resourceDescriptor || !detailResourceDescriptor ||
      !publicRoutesResourceDescriptor || !moduleUsageResourceDescriptor
    ) {
      throw new Error("Runtime Modules Table provider descriptor has no resource.");
    }

    const query = async (request: PhiTableProviderQueryRequest) => {
      const builderState = getPhiDeveloperBuilderStateSnapshot();
      if (request.resourceKey === DETAIL_RESOURCE_KEY) {
        const moduleId = typeof request.params?.moduleId === "string" ? request.params.moduleId : "";
        const areaLabels = readAreaLabels(request.params);
        const detailLabels = readLabelMap(request.params, "detailLabels");
        return {
          ...queryPhiStaticTableResource(
            {
              descriptor: detailResourceDescriptor,
              rows: buildRuntimeModuleDetailRows(
                builderState,
                moduleId,
                areaLabels,
                detailLabels,
                readLabelMap(request.params, "categoryLabels"),
              ),
            },
            request,
          ),
          /*
           * The closing row, in the two columns the list above it uses. A Module active nowhere answers
           * with a dash rather than with nothing: an empty cell would read as one that failed to load,
           * and "nowhere" is a state worth seeing on the page that decides it.
           */
          summary: {
            activeAreasLabel: detailLabels?.activeAreas ?? "Active areas",
            activeAreas: buildRuntimeModuleActiveAreasLabel(builderState, moduleId, areaLabels) || "–",
          },
        };
      }
      if (request.resourceKey === MODULE_USAGE_RESOURCE_KEY) {
        return queryPhiStaticTableResource(
          {
            descriptor: moduleUsageResourceDescriptor,
            rows: (builderState.moduleDeactivationRequest?.usage ?? []).map((entry) => ({ ...entry })),
          },
          request,
        );
      }
      if (request.resourceKey === PUBLIC_ROUTES_RESOURCE_KEY) {
        return queryPhiStaticTableResource(
          {
            descriptor: publicRoutesResourceDescriptor,
            rows: (builderState.publicRouteCollisionRequest?.answers ?? []).map((answer) => {
              // Moving an address nobody has been served differs from moving one that stands in an index.
              const statusLabels = readLabelMap(request.params, "statusLabels");
              return {
                ...answer,
                status: answer.published
                  ? statusLabels?.live ?? "Live"
                  : statusLabels?.notLive ?? "Not published yet",
              };
            }),
          },
          request,
        );
      }
      if (request.resourceKey !== RESOURCE_KEY) {
        throw new Error("Unknown Runtime Modules Table resource.");
      }
      /*
       * The two view filters are read here rather than left to the generic row matcher: neither is a
       * field on a row -- one asks about eligibility, the other inverts a category -- and both are
       * dropped from the query so the matcher does not look for columns that do not exist.
       */
      const { view, query: filteredQuery } = readRuntimeModulesTableView(request.query);
      return queryPhiStaticTableResource(
        {
          descriptor: resourceDescriptor,
          rows: [
            ...buildUnresolvedRuntimeModuleRows(builderState, view, readMissingLabels(request.params)),
            ...buildRuntimeModuleRows(
              builderState,
              readLabelMap(request.params, "categoryLabels"),
              view,
              readServerUnavailableLabels(request.params),
            ),
          ],
        },
        { ...request, query: filteredQuery },
      );
    };

    const mutate = async (
      request: PhiTableProviderMutationRequest,
    ): Promise<PhiTableProviderMutationResult> => {
      const builderState = getPhiDeveloperBuilderStateSnapshot();
      if (request.resourceKey === MODULE_USAGE_RESOURCE_KEY) {
        return { status: "rejected", invalidation: "none", errorCode: "unsupported-mutation" };
      }
      if (request.resourceKey === PUBLIC_ROUTES_RESOURCE_KEY) {
        if (request.kind !== "field" || request.fieldKey !== "path") {
          return { status: "rejected", invalidation: "none", errorCode: "unsupported-mutation" };
        }
        const path = typeof request.proposedValue === "string" ? request.proposedValue.trim() : "";
        answerPhiBuilderPublicRouteCollision(String(request.rowIdentity), path);
        return { status: "accepted", invalidation: "none", rowPatch: { path } };
      }
      if (request.resourceKey !== RESOURCE_KEY) {
        throw new Error("Unknown Runtime Modules Table resource.");
      }
      if (request.kind !== "field") {
        return { status: "rejected", invalidation: "none", errorCode: "unsupported-mutation" };
      }

      const moduleId = String(request.rowIdentity);
      const definition = builderState.runtimeModuleDefinitions.find((candidate) => candidate.moduleId === moduleId);
      if (!definition) {
        return { status: "rejected", invalidation: "none", errorCode: "not-found", message: "Module not found." };
      }
      if (builderState.serverUnavailableModules?.[definition.moduleId]) {
        return {
          status: "rejected",
          invalidation: "none",
          errorCode: "server-unavailable",
          message: `"${definition.title}" needs a server part this Site does not provide.`,
        };
      }
      const baseAreaKey = resolveModuleBaseAreaKey(moduleId);
      const proposedActive = request.proposedValue === true;

      /*
       * The one question a switch cannot answer by itself.
       *
       * Asked only when Public is among the Areas being turned on, because Public is the only address
       * space two Modules can contest. Nothing is applied while the question stands: a Module is active
       * with every route addressed or it is not active, so the switch springs back and the dialog is
       * what enables it.
       */
      const askAboutPublicAddresses = (cmsAreas: readonly PhiCmsAreaKey[]) => {
        if (!proposedActive || !cmsAreas.includes("public")) {
          return false;
        }
        const answers = resolvePhiBuilderPublicRouteCollisionAnswers(builderState, definition.moduleId);
        if (answers.length === 0) {
          return false;
        }
        openPhiBuilderPublicRouteCollisionRequest({
          moduleId: definition.moduleId,
          moduleTitle: definition.title,
          areas: cmsAreas.filter((areaKey): areaKey is PhiCmsAreaKey & PhiDeveloperBuilderArea =>
            isPhiBuilderAreaKey(areaKey)),
          answers,
        });
        return true;
      };

      /*
       * A Site Page on the package path, outside Public, which the Module has no other address to yield to.
       *
       * Read from the Area's stored catalog, loaded where this session never opened the Area: the Pages are
       * the Site's, and an Area the Builder did not visit has them all the same. The newcomer bears the
       * cost, so the switch springs back with the Page named until the Site moves it.
       */
      const findSitePageOnPackagePath = async (cmsAreas: readonly PhiCmsAreaKey[]) => {
        if (!proposedActive) return null;
        for (const areaKey of cmsAreas) {
          if (areaKey === "public" || !isPhiBuilderAreaKey(areaKey)) continue;
          const pages = builderState.persistedPageCatalogByArea?.[areaKey]
            ?? await loadPhiBuilderPersistedPageCatalog(areaKey);
          const sitePagePaths = pages
            .filter((entry) => !entry.tombstoned && !entry.ownerModuleId && typeof entry.path === "string")
            .map((entry) => entry.path as string);
          const held = findPhiBuilderSitePageOnModulePackagePath(definition.moduleId, sitePagePaths);
          if (held) return { areaKey, ...held };
        }
        return null;
      };
      const refuseShellProviderTaken = (cmsAreas: readonly PhiCmsAreaKey[]) => {
        if (!proposedActive) return null;
        const held = findPhiBuilderShellProviderHolder(builderState, definition.moduleId, cmsAreas);
        if (!held) return null;
        const holderTitle = builderState.runtimeModuleDefinitions
          .find((entry) => entry.moduleId === held.holderModuleId)?.title ?? held.holderModuleId;
        return {
          status: "rejected" as const,
          invalidation: "none" as const,
          errorCode: "shell-provider-taken",
          message: `"${definition.title}" brings its own Header and Footer for Area ${areaLabelFor(held.areaKey, request.params)}, `
            + `where "${holderTitle}" already brings them. Switch "${holderTitle}" off there first.`,
        };
      };
      // Said once the switch is accepted: the Area's look changes, and the structure it stored is kept.
      const shellProviderNotice = (cmsAreas: readonly PhiCmsAreaKey[]) =>
        proposedActive && coversPhiBuilderStoredShellStructure(builderState, definition.moduleId, cmsAreas)
          ? { message: PHI_BUILDER_SHELL_PROVIDER_NOTICE }
          : {};
      const refusePackagePathTaken = (held: { areaKey: string; prefix: string; path: string }) => ({
        status: "rejected" as const,
        invalidation: "none" as const,
        errorCode: "package-path-taken",
        message: `"${definition.title}" answers under ${held.prefix} in Area ${areaLabelFor(held.areaKey, request.params)}, `
          + `where the Site Page ${held.path} stands. Move the Page first.`,
      });

      /*
       * What switching this Module off would stop drawing.
       *
       * Read from the Site rather than from anything the Builder holds: the blocks sit in stored page
       * trees, which no workspace loads. Nothing is applied while the answer is pending -- the switch
       * springs back and the dialog is what completes the gesture. A read that fails throws out of here
       * and the mutation is refused with the reason: the dialog may only say "nothing is in use" when
       * the Site has said so.
       */
      const askAboutBlocksInUse = async (cmsAreas: readonly PhiCmsAreaKey[]) => {
        if (proposedActive) {
          return false;
        }
        const areas = cmsAreas.filter(
          (areaKey): areaKey is PhiCmsAreaKey & PhiDeveloperBuilderArea =>
            isPhiBuilderAreaKey(areaKey) && isModuleActiveInArea(builderState, definition, areaKey),
        );
        const signInLost = leavesPublicWithoutSignIn(builderState, definition, areas);
        const usage: PhiBuilderModuleUsageEntry[] = signInLost
          ? [{
              key: "public:sign-in",
              area: areaLabelFor("public", request.params),
              where: signInLabel(request.params),
              blocks: null,
            }]
          : [];
        for (const areaKey of areas) {
          const entries = await loadPhiBuilderModuleBlockUsage(areaKey, definition.moduleId);
          for (const entry of entries) {
            usage.push({
              key: `${areaKey}:${entry.kind}:${entry.pageScopeId ?? entry.presetKey ?? "shell"}`,
              area: areaLabelFor(areaKey, request.params),
              where: entry.kind === "area"
                ? shellLabel(request.params)
                : entry.path ?? `${entry.ownerModuleId ?? ""}/${entry.presetKey ?? ""}`,
              blocks: entry.blocks,
            });
          }
        }
        if (usage.length === 0) {
          return false;
        }
        openPhiBuilderModuleDeactivationRequest({
          moduleId: definition.moduleId,
          moduleTitle: definition.title,
          areas,
          usage,
        });
        return true;
      };

      const applyAreaChange = (cmsAreas: readonly PhiCmsAreaKey[]) => {
        // Read now: another switch may have been applied while this one waited for the server.
        const latest = getPhiDeveloperBuilderStateSnapshot();
        const changes = cmsAreas
          .filter((areaKey): areaKey is PhiCmsAreaKey & PhiDeveloperBuilderArea => isPhiBuilderAreaKey(areaKey))
          .map((areaKey) => {
            const currentModuleIds = latest.runtimeModuleIdsByArea[areaKey] ?? [];
            return {
              area: areaKey,
              selectedIds: proposedActive
                ? [...currentModuleIds, definition.moduleId]
                : currentModuleIds.filter((candidateId) => candidateId !== definition.moduleId),
            };
          });
        applyPhiBuilderRuntimeModuleSelectionChanges(changes);
      };

      // Always active: neither the row's switch nor an Area's checkbox has anything to decide.
      if (definition.activation === "always") {
        return {
          status: "rejected",
          invalidation: "none",
          errorCode: "locked",
          message: `"${definition.title}" is part of the platform and runs in every Area it is eligible for.`,
        };
      }

      // The row's switch: the Module as a whole, i.e. every eligible Area in one gesture.
      if (request.fieldKey === "active") {
        if (baseAreaKey != null) {
          return {
            status: "rejected",
            invalidation: "none",
            errorCode: "locked",
            message: `"${definition.title}" is Area "${baseAreaKey}"'s Base module and always runs there.`,
          };
        }
        const shellProviderTaken = refuseShellProviderTaken(definition.eligibleAreas);
        if (shellProviderTaken) return shellProviderTaken;
        const heldPackagePath = await findSitePageOnPackagePath(definition.eligibleAreas);
        if (heldPackagePath) return refusePackagePathTaken(heldPackagePath);
        if (askAboutPublicAddresses(definition.eligibleAreas)) {
          return { status: "rejected", invalidation: "none", errorCode: "public-address-taken" };
        }
        try {
          if (await askAboutBlocksInUse(definition.eligibleAreas)) {
            return { status: "rejected", invalidation: "none", errorCode: "module-in-use" };
          }
        } catch (error) {
          return rejectUsageUnknown(error);
        }
        try {
          applyAreaChange(definition.eligibleAreas);
        } catch (error) {
          return {
            status: "rejected",
            invalidation: "none",
            errorCode: "invalid-selection",
            message: error instanceof Error ? error.message : "Invalid Module selection.",
          };
        }
        return {
          status: "accepted",
          invalidation: "view",
          rowPatch: { active: proposedActive },
          ...shellProviderNotice(definition.eligibleAreas),
        };
      }

      // An area_* checkbox: one Area's own choice.
      const areaKey = request.fieldKey.startsWith("area_") ? request.fieldKey.slice("area_".length) : null;
      if (!areaKey || !isPhiCmsAreaKey(areaKey)) {
        return { status: "rejected", invalidation: "none", errorCode: "unsupported-mutation" };
      }
      if (areaKey === baseAreaKey) {
        return {
          status: "rejected",
          invalidation: "none",
          errorCode: "locked",
          message: `"${definition.title}" is this Area's Base module and is always active there.`,
        };
      }
      if (!definition.eligibleAreas.includes(areaKey)) {
        return {
          status: "rejected",
          invalidation: "none",
          errorCode: "ineligible",
          message: `"${definition.title}" is not eligible for Area "${areaKey}".`,
        };
      }
      const areaShellProviderTaken = refuseShellProviderTaken([areaKey]);
      if (areaShellProviderTaken) return areaShellProviderTaken;
      const heldAreaPackagePath = await findSitePageOnPackagePath([areaKey]);
      if (heldAreaPackagePath) return refusePackagePathTaken(heldAreaPackagePath);
      if (askAboutPublicAddresses([areaKey])) {
        return { status: "rejected", invalidation: "none", errorCode: "public-address-taken" };
      }
      try {
        if (await askAboutBlocksInUse([areaKey])) {
          return { status: "rejected", invalidation: "none", errorCode: "module-in-use" };
        }
      } catch (error) {
        return rejectUsageUnknown(error);
      }
      try {
        applyAreaChange([areaKey]);
      } catch (error) {
        return {
          status: "rejected",
          invalidation: "none",
          errorCode: "invalid-selection",
          message: error instanceof Error ? error.message : "Invalid Module selection.",
        };
      }
      return {
        status: "accepted",
        invalidation: "view",
        rowPatch: { [request.fieldKey]: proposedActive },
        ...shellProviderNotice([areaKey]),
      };
    };

    return {
      key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.runtimeModulesTable,
      resources: [
        resourceDescriptor,
        detailResourceDescriptor,
        publicRoutesResourceDescriptor,
        moduleUsageResourceDescriptor,
      ],
      query,
      mutate,
    };
    // The rows' identity; the functions read the snapshot, so the rule cannot see that these matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtimeModuleDefinitions, runtimeModuleIdsByArea, serverUnavailableModules, unresolvedModuleIdsByArea]);

  return <PhiTableProviderClient registration={registration}>{children}</PhiTableProviderClient>;
}
