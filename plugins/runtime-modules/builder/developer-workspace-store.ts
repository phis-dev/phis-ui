"use client";

import { PHI_WORKSPACE_CATALOG_SCOPE } from "../../../components/workspace/catalog-store";
import type { PhiCmsContentWidgetNode, PhiCmsLayoutRenderNode, PhiCmsTreeControllerSettings } from "../../../types/cms";
import { isPhiBuilderAreaKey } from "../../../constants/cms-areas";
import {
  prunePhiSignalRoutesFromConfig,
  type PhiSignalRouteReceiverTarget,
} from "../../../helpers/signal-route-lifecycle";
import { createPhiSignalCorrelationId } from "../../../components/runtime/runtime-signal-bus";
import { useRef, useSyncExternalStore } from "react";

import { createPhiPluginStateStore } from "../../../components/state/plugin-state-store";
import {
  phiWorkspaceCatalogStore,
  type PhiWorkspaceCatalogState,
} from "../../../components/workspace/catalog-store";
import type {
  PhiBuilderModuleDeactivationRequest,
  PhiBuilderPublicRouteCollisionRequest,
  PhiDeveloperBuilderArea,
  PhiDeveloperBuilderDraftAllocation,
  PhiDeveloperBuilderEffectsRequest,
  PhiDeveloperBuilderMode,
  PhiDeveloperBuilderCommandWorkspace,
  PhiDeveloperBuilderNodeKind,
  PhiDeveloperBuilderPageMetaDraft,
  PhiDeveloperBuilderRegionDraft,
  PhiDeveloperBuilderState,
  PhiDeveloperBuilderWorkspaceState,
} from "./developer-workspace-types";
import type { PhiRenderableBlockEffects } from "../../../types/renderable-block";
import type { PhiCmsInstanceId } from "../../../types/cms-instance-id";
import type { PhiAnchorWidgetPlacement } from "../../../components/controls/phi-anchor-control-contract";
import { createPhiBuilderHistoryContext, phiBuilderHistory, type PhiBuilderHistoryRecording } from "./history";
import { createPhiBuilderDraftAllocationKey } from "./draft-allocation-key";
import { clearPhiBuilderNavigationDraft } from "./navigation-store";
import {
  getPhiBuilderPageDraftKey,
  getPhiBuilderRegionDraftKey,
  PHI_BUILDER_PAGE_REGION_KEYS,
  PHI_BUILDER_SHELL_REGION_KEYS,
} from "./region-keys";
import type { PhiAreaRootRoute, PhiAreaMeta } from "../../../helpers/cms-area-config";
import {
  openPhiWorkspacePage,
  setPhiWorkspacePageKey,
} from "./workspace-catalog-actions";

export function normalizePhiDeveloperBuilderArea(scopeKey: string): PhiDeveloperBuilderArea {
  return isPhiBuilderAreaKey(scopeKey) ? scopeKey : "public";
}

function createDefaultBuilderState(): PhiDeveloperBuilderState {
  const defaultPageKey = "";

  return {
    nodeKey: `page:${defaultPageKey}`,
    nodeId: null,
    nodeKind: "page",
    selectedRegionKey: null,
    selectedRootRegionKey: null,
    selectedLayoutAnchor: "center",
    pageMetaDrafts: {},
    inspectorOpen: false,
    signalWiringRequest: null,
    signalWiring: {
      senderAddress: null,
      senderCapabilityId: null,
      receiverAddress: null,
      receiverCapabilityId: null,
      fieldKey: null,
    },
    effectsEditorRequest: null,
    publicRouteCollisionRequest: null,
    moduleDeactivationRequest: null,
    builderMode: "editor",
    debugScaffold: false,
    commandWorkspace: null,
    pickerWidgetCategoryFilters: [],
    areaRootRouteDrafts: {},
    areaRootRoutes: {},
    areaMetaDrafts: {},
    areaMeta: {},
    areaControllerSettings: {},
    pageControllerSettings: {},
    deletedPageDrafts: {},
    draftAllocations: {},
    modulesDirtyAreas: [],
  };
}

export const builderWorkspaceStore = createPhiPluginStateStore<PhiDeveloperBuilderState>(
  "@phis/ui/developer-workspace",
  createDefaultBuilderState,
);

const builderEffectsCommitters = new Map<
  string,
  (effects: PhiRenderableBlockEffects) => void
>();

export function openPhiDeveloperBuilderEffectsEditor(
  effects: PhiRenderableBlockEffects,
  target: PhiDeveloperBuilderEffectsRequest["target"],
  onCommit: (effects: PhiRenderableBlockEffects) => void,
) {
  const correlationId = createPhiSignalCorrelationId();
  const previousRequest = builderWorkspaceStore.getSnapshot(PHI_WORKSPACE_CATALOG_SCOPE).effectsEditorRequest;
  if (previousRequest) {
    builderEffectsCommitters.delete(previousRequest.correlationId);
  }
  builderEffectsCommitters.set(correlationId, onCommit);
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    effectsEditorRequest: { correlationId, effects, target, preview: null },
  }));
}

/**
 * What the open editor shows now, for the canvas to draw while it is being chosen.
 *
 * Nothing is committed and no history entry is written: dragging a slider is one gesture and would
 * otherwise leave a hundred steps to undo, each of them a value nobody stopped at. The correlation is
 * checked because the editor that sent this may already be closed -- a late message from a gesture that
 * ended must not put a picture back on a node whose editor is gone.
 */
export function previewPhiDeveloperBuilderEffects(
  correlationId: string,
  preview: PhiRenderableBlockEffects,
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => (
    current.effectsEditorRequest?.correlationId === correlationId
      ? { ...current, effectsEditorRequest: { ...current.effectsEditorRequest, preview } }
      : current
  ));
}

/**
 * The effects a node is drawn with while its editor stands open, or nothing where none is.
 *
 * The node names itself rather than asking whether it is selected, because the editor belongs to the
 * node whose toolbar opened it and the selection may have moved on.
 */
export function readPhiDeveloperBuilderEffectsPreview(
  state: PhiDeveloperBuilderState,
  kind: PhiDeveloperBuilderNodeKind,
  blockId: PhiCmsInstanceId | null,
): PhiRenderableBlockEffects | null {
  const request = state.effectsEditorRequest;
  if (!request?.preview) return null;
  return request.target.kind === kind && request.target.blockId === blockId ? request.preview : null;
}

export function completePhiDeveloperBuilderEffectsEditor(
  request: PhiDeveloperBuilderEffectsRequest,
  effects?: PhiRenderableBlockEffects,
) {
  const onCommit = builderEffectsCommitters.get(request.correlationId);
  builderEffectsCommitters.delete(request.correlationId);
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    effectsEditorRequest:
      current.effectsEditorRequest?.correlationId === request.correlationId
        ? null
        : current.effectsEditorRequest,
  }));
  if (effects) {
    onCommit?.(effects);
  }
}

/**
 * The question a Module's switch could not answer on its own.
 *
 * Opening it changes nothing about the Site: the request holds what was asked for -- which Module, for
 * which Areas, and which addresses are contested -- and the answer is what enables the Module. A second
 * question replaces the first, because there is only one dialog and only one gesture behind it.
 */
export function openPhiBuilderPublicRouteCollisionRequest(
  request: Omit<PhiBuilderPublicRouteCollisionRequest, "correlationId">,
) {
  const correlationId = createPhiSignalCorrelationId();
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    publicRouteCollisionRequest: { ...request, correlationId },
  }));
  return correlationId;
}

/** The address being typed for one contested route. */
export function answerPhiBuilderPublicRouteCollision(
  presetKey: string,
  path: string,
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
    const request = current.publicRouteCollisionRequest;
    if (!request) {
      return current;
    }
    return {
      ...current,
      publicRouteCollisionRequest: {
        ...request,
        answers: request.answers.map((answer) =>
          answer.presetKey === presetKey ? { ...answer, path } : answer),
      },
    };
  });
}

/**
 * What switching a Module off takes off the Site, put to the person doing it.
 *
 * Opened only when there is something to say: a Module nothing draws from is switched off without a
 * word, because a dialog that always says "nothing happens" is a dialog nobody reads.
 */
export function openPhiBuilderModuleDeactivationRequest(
  request: Omit<PhiBuilderModuleDeactivationRequest, "correlationId">,
) {
  const correlationId = createPhiSignalCorrelationId();
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    moduleDeactivationRequest: { ...request, correlationId },
  }));
  return correlationId;
}

export function closePhiBuilderModuleDeactivationRequest() {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) =>
    current.moduleDeactivationRequest === null
      ? current
      : { ...current, moduleDeactivationRequest: null });
}

export function closePhiBuilderPublicRouteCollisionRequest() {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) =>
    current.publicRouteCollisionRequest === null
      ? current
      : { ...current, publicRouteCollisionRequest: null });
}

export type PhiDeveloperBuilderNodeSelection = {
  nodeKey: string;
  nodeId?: PhiCmsInstanceId | null;
  nodeKind: PhiDeveloperBuilderNodeKind;
  regionType?: number | null;
  regionKey?: string | null;
  selectedLayoutAnchor?: PhiAnchorWidgetPlacement | null;
  openWiring?: boolean;
};

/**
 * The selection a Page opens with: the Page itself, nothing inside it chosen, the Inspector closed and
 * the Pages sidebar showing. One answer for every way a Page is opened -- a click in the tree, a route
 * change, a new Page -- which used to be four copies that had drifted apart.
 */
function resetPhiBuilderSelectionToPage(
  current: PhiDeveloperBuilderState,
  pageKey: string,
): PhiDeveloperBuilderState {
  return {
    ...current,
    nodeKey: `page:${pageKey}`,
    nodeId: null,
    nodeKind: "page",
    selectedRegionKey: null,
    selectedRootRegionKey: null,
    inspectorOpen: false,
  };
}

export function selectPhiDeveloperBuilderNode(
  selection: PhiDeveloperBuilderNodeSelection,
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    nodeKey: selection.nodeKey,
    nodeId: selection.nodeId ?? null,
    nodeKind: selection.nodeKind,
    selectedRegionKey:
      selection.nodeKind === "region" || selection.nodeKind === "slot"
        ? selection.regionKey ?? null
        : null,
    selectedRootRegionKey:
      selection.nodeKind === "layout" ||
      selection.nodeKind === "widget"
        ? selection.regionKey ?? null
        : null,
    selectedLayoutAnchor:
      (selection.nodeKind === "layout") &&
      selection.selectedLayoutAnchor
        ? selection.selectedLayoutAnchor
        : current.selectedLayoutAnchor,
    /*
     * Wiring opens its own overlay, which is declared in the Builder Area preset and therefore cannot be
     * opened by flipping a flag: the controller dispatches to it once the overlay and its Form have
     * registered. Recording the request is this store's whole part in it.
     */
    signalWiringRequest: selection.openWiring === true
      ? { correlationId: createPhiSignalCorrelationId() }
      : current.signalWiringRequest,
    inspectorOpen:
      selection.openWiring !== true &&
      (selection.nodeKind === "region" ||
        selection.nodeKind === "layout" ||
        selection.nodeKind === "widget"),
  }));
}

const builderRegionDraftStore = createPhiPluginStateStore<Record<string, PhiDeveloperBuilderRegionDraft>>(
  "@phis/ui/developer-region-drafts",
  () => ({}),
);

/*
 * The content version each Widget's next save builds on, as the last save answered it. Kept beside the
 * drafts, so an undo that brings an older node back does not bring its version back, and adopting one is
 * neither a history step nor an unsaved change.
 */
const builderContentVersionStore = createPhiPluginStateStore<Record<string, number>>(
  "@phis/ui/developer-content-versions",
  () => ({}),
);

export function storePhiBuilderContentVersions(contentVersions: Readonly<Record<string, number>>) {
  builderContentVersionStore.patch("default", (current) => ({ ...current, ...contentVersions }));
}

/**
 * The version a save states for a Widget: the newer of what its draft node was read with and what a save
 * answered since. Version ids only grow, so a draft read anew from the server is taken where it is ahead.
 */
export function readPhiBuilderContentVersionId(widgetId: string, draftVersionId: number | null) {
  const saved = builderContentVersionStore.getSnapshot("default")[widgetId];
  return saved == null || (draftVersionId != null && draftVersionId > saved) ? draftVersionId : saved;
}

const builderDraftContextGenerations = new Map<string, number>();

export function getPhiBuilderDraftContextGeneration(context: string) {
  return builderDraftContextGenerations.get(context) ?? 0;
}

export function patchPhiDeveloperBuilderState(
  next: Partial<Pick<PhiDeveloperBuilderState, "pickerWidgetCategoryFilters">>,
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    ...next,
  }));
}

type PhiBuilderRegionDraftMutationOptions = {
  history?: PhiBuilderHistoryRecording | null;
};

export function setPhiDeveloperRegionDraft(
  draftKey: string,
  draft: PhiDeveloperBuilderRegionDraft,
  options?: PhiBuilderRegionDraftMutationOptions,
) {
  const previousDraft = builderRegionDraftStore.getSnapshot("default")[draftKey] ?? null;
  if (Object.is(previousDraft, draft)) {
    return;
  }

  builderRegionDraftStore.patch("default", (current) => {
    return {
      ...current,
      [draftKey]: draft,
    };
  });

  if (options?.history) {
    phiBuilderHistory.record(options.history.context, {
      action: options.history.action,
      ...(options.history.coalesceKey ? { coalesceKey: options.history.coalesceKey } : {}),
      before: {
        kind: "regionDrafts",
        drafts: { [draftKey]: previousDraft },
      },
      after: {
        kind: "regionDrafts",
        drafts: { [draftKey]: draft },
      },
    });
  }
}

function pruneWidgetNodeSignalRoutes(
  node: PhiCmsContentWidgetNode,
  targets: readonly PhiSignalRouteReceiverTarget[],
): PhiCmsContentWidgetNode {
  const config = prunePhiSignalRoutesFromConfig(node.config ?? {}, targets);
  return config === node.config ? node : { ...node, config };
}

function pruneLayoutNodeSignalRoutes(
  node: PhiCmsLayoutRenderNode,
  targets: readonly PhiSignalRouteReceiverTarget[],
): PhiCmsLayoutRenderNode {
  const config = prunePhiSignalRoutesFromConfig(node.config ?? {}, targets);
  const childLayouts = (node.childLayouts ?? []).map((child) =>
    pruneLayoutNodeSignalRoutes(child, targets),
  );
  const childWidgets = (node.childWidgets ?? []).map((child) =>
    pruneWidgetNodeSignalRoutes(child, targets),
  );

  return config === node.config &&
    childLayouts.every((child, index) => child === node.childLayouts?.[index]) &&
    childWidgets.every((child, index) => child === node.childWidgets?.[index])
    ? node
    : { ...node, config, childLayouts, childWidgets };
}

function pruneRegionDraftSignalRoutes(
  draft: PhiDeveloperBuilderRegionDraft,
  targets: readonly PhiSignalRouteReceiverTarget[],
): PhiDeveloperBuilderRegionDraft {
  const rootNode = draft.rootNode ? pruneLayoutNodeSignalRoutes(draft.rootNode, targets) : draft.rootNode;
  const regionConfig = draft.regionConfig
    ? prunePhiSignalRoutesFromConfig(draft.regionConfig, targets)
    : draft.regionConfig;

  return rootNode === draft.rootNode && regionConfig === draft.regionConfig
    ? draft
    : { ...draft, rootNode, regionConfig };
}

function draftCanOwnRoutesToDeletedReceiver(
  draftKey: string,
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  targets: readonly PhiSignalRouteReceiverTarget[],
) {
  const areaPrefix = `${area}:`;
  if (!draftKey.startsWith(areaPrefix)) {
    return false;
  }

  if (targets.some((target) => target.scope === "area")) {
    return true;
  }

  if (!targets.some((target) => target.scope === "page")) {
    return false;
  }

  const remainder = draftKey.slice(areaPrefix.length);
  return !remainder.includes(":") || draftKey.startsWith(`${area}:${pageKey}:`);
}

export function setPhiDeveloperRegionDraftAndPruneSignalRoutes({
  draftKey,
  draft,
  area,
  pageKey,
  targets,
  history,
}: {
  draftKey: string;
  draft: PhiDeveloperBuilderRegionDraft;
  area: PhiDeveloperBuilderArea;
  pageKey: string;
  targets: readonly PhiSignalRouteReceiverTarget[];
  history?: PhiBuilderHistoryRecording | null;
}) {
  const previousDrafts = builderRegionDraftStore.getSnapshot("default");
  let nextDraftsSnapshot = previousDrafts;
  builderRegionDraftStore.patch("default", (current) => {
    const nextDrafts = {
      ...current,
      [draftKey]: draft,
    };
    let changed = !Object.is(current[draftKey], draft);

    for (const [candidateKey, candidateDraft] of Object.entries(nextDrafts)) {
      if (!draftCanOwnRoutesToDeletedReceiver(candidateKey, area, pageKey, targets)) {
        continue;
      }

      const nextDraft = pruneRegionDraftSignalRoutes(candidateDraft, targets);
      if (nextDraft !== candidateDraft) {
        nextDrafts[candidateKey] = nextDraft;
        changed = true;
      }
    }

    nextDraftsSnapshot = changed ? nextDrafts : current;
    return nextDraftsSnapshot;
  });

  if (history && nextDraftsSnapshot !== previousDrafts) {
    const changedKeys = new Set([
      ...Object.keys(previousDrafts),
      ...Object.keys(nextDraftsSnapshot),
    ]);
    const before: Record<string, PhiDeveloperBuilderRegionDraft | null> = {};
    const after: Record<string, PhiDeveloperBuilderRegionDraft | null> = {};
    for (const key of changedKeys) {
      if (Object.is(previousDrafts[key], nextDraftsSnapshot[key])) {
        continue;
      }
      before[key] = previousDrafts[key] ?? null;
      after[key] = nextDraftsSnapshot[key] ?? null;
    }
    phiBuilderHistory.record(history.context, {
      action: history.action,
      ...(history.coalesceKey ? { coalesceKey: history.coalesceKey } : {}),
      before: { kind: "regionDrafts", drafts: before },
      after: { kind: "regionDrafts", drafts: after },
    });
  }
}

export function restorePhiDeveloperRegionDrafts(
  drafts: Record<string, PhiDeveloperBuilderRegionDraft | null>,
) {
  builderRegionDraftStore.patch("default", (current) => {
    const next = { ...current };
    for (const [draftKey, draft] of Object.entries(drafts)) {
      if (draft == null) {
        delete next[draftKey];
      } else {
        next[draftKey] = draft;
      }
    }
    return next;
  });
}

export function setPhiDeveloperRegionDraftsWithHistory(
  drafts: Record<string, PhiDeveloperBuilderRegionDraft>,
  options: { history: PhiBuilderHistoryRecording },
) {
  const current = builderRegionDraftStore.getSnapshot("default");
  const before: Record<string, PhiDeveloperBuilderRegionDraft | null> = {};
  const after: Record<string, PhiDeveloperBuilderRegionDraft | null> = {};
  let changed = false;

  for (const [draftKey, draft] of Object.entries(drafts)) {
    if (Object.is(current[draftKey], draft)) {
      continue;
    }
    before[draftKey] = current[draftKey] ?? null;
    after[draftKey] = draft;
    changed = true;
  }
  if (!changed) {
    return;
  }

  builderRegionDraftStore.patch("default", (existing) => ({
    ...existing,
    ...drafts,
  }));
  phiBuilderHistory.record(options.history.context, {
    action: options.history.action,
    before: { kind: "regionDrafts", drafts: before },
    after: { kind: "regionDrafts", drafts: after },
  });
}

/**
 * What the Areas answered, as the server sent it with the workspace.
 *
 * Replaces the baseline whole rather than merging: it is one server answer about every Area, and half
 * of an older one beside half of a newer one would be a state no Site was ever in.
 */
export function setPhiDeveloperBuilderAreaRootRoutes(
  areaRootRoutes: Record<string, PhiAreaRootRoute | null>,
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) =>
    JSON.stringify(current.areaRootRoutes) === JSON.stringify(areaRootRoutes)
      ? current
      : { ...current, areaRootRoutes });
}

/**
 * What an Area's root does right now: this session's answer, or the one it arrived with.
 *
 * `undefined` in the drafts is an Area nobody touched, which is why it cannot simply be defaulted --
 * `null` there is a Builder asking for the code-owned preset back, and that is a different sentence
 * from never having been asked.
 */
export function readPhiBuilderEffectiveAreaRootRoute(
  state: Pick<PhiDeveloperBuilderWorkspaceState, "areaRootRouteDrafts" | "areaRootRoutes">,
  area: string,
): PhiAreaRootRoute | null {
  const draft = state.areaRootRouteDrafts?.[area];
  return draft !== undefined ? draft : state.areaRootRoutes?.[area] ?? null;
}

/**
 * The Area's stored answers moved forward to what a save has just written.
 *
 * The baseline otherwise only changes when the server sends the workspace again, and the Builder's
 * chrome is one layout across `/shells` and `/pages`: walking between them re-renders neither, so a
 * saved root route stayed invisible to the Page list until a full reload. Since `/pages` deliberately
 * reads the stored answer rather than the one being edited, that is the moment it has to learn it.
 *
 * Only ever called with what a write returned successfully, which is why this states the baseline
 * rather than guessing at it: the value that was sent is the value the server now holds.
 */
export function commitPhiDeveloperBuilderAreaConfig(
  area: PhiDeveloperBuilderArea,
  committed: { rootRoute: PhiAreaRootRoute | null; meta: PhiAreaMeta | null },
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
    const rootRoutes = { ...current.areaRootRoutes, [area]: committed.rootRoute };
    const areaMeta = { ...current.areaMeta, [area]: committed.meta };
    return JSON.stringify(current.areaRootRoutes) === JSON.stringify(rootRoutes) &&
      JSON.stringify(current.areaMeta) === JSON.stringify(areaMeta)
      ? current
      : { ...current, areaRootRoutes: rootRoutes, areaMeta };
  });
}

/**
 * The answer the Area has written down, which is not always the one being edited.
 *
 * `/pages` reads this rather than the effective one above. The two workspaces do not share a moment:
 * a Select in `/shells` that has been changed but not saved exists nowhere except in this session, so
 * a Page offered on the strength of it is a Page the server does not serve -- and authoring there
 * writes a revision for a root nobody is drawn. Two Modules can each hold a `/` of their own that way,
 * both edited, one displayed.
 *
 * Saving is what makes the answer visible here, because saving is what makes it visible to the server:
 * from that moment both halves read one revision and cannot disagree about which Page `/` is.
 */
export function readPhiBuilderStoredAreaRootRoute(
  state: Pick<PhiDeveloperBuilderWorkspaceState, "areaRootRoutes">,
  area: string,
): PhiAreaRootRoute | null {
  return state.areaRootRoutes?.[area] ?? null;
}

/**
 * The Area's root route, as the Builder is editing it.
 *
 * `undefined` clears the entry, which is not the same as `null`: the first says nobody touched this
 * Area in this session and the Area's stored answer stands, the second says the Builder chose the
 * default back and the write has to remove the stored config.
 */
export function setPhiDeveloperBuilderAreaRootRoute(
  area: PhiDeveloperBuilderArea,
  rootRoute: PhiAreaRootRoute | null | undefined,
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
    const next = { ...current.areaRootRouteDrafts };
    if (rootRoute === undefined) {
      delete next[area];
    } else {
      next[area] = rootRoute;
    }
    return { ...current, areaRootRouteDrafts: next };
  });
}

/** What the Areas answered about being found, as the server sent it with the workspace. */
export function setPhiDeveloperBuilderAreaMetaBaseline(
  areaMeta: Record<string, PhiAreaMeta | null>,
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) =>
    JSON.stringify(current.areaMeta) === JSON.stringify(areaMeta)
      ? current
      : { ...current, areaMeta });
}

/** What each Area's Shell tells its Controllers, as the server sent it with the workspace. */
export function setPhiDeveloperBuilderAreaControllerSettings(
  settingsByArea: Record<string, PhiCmsTreeControllerSettings>,
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) =>
    JSON.stringify(current.areaControllerSettings) === JSON.stringify(settingsByArea)
      ? current
      : { ...current, areaControllerSettings: settingsByArea });
}

/** What a Page tells its Controllers, by its Page meta draft key, as the server sent it with the Page. */
export function setPhiDeveloperBuilderPageControllerSettings(
  draftKey: string,
  settings: PhiCmsTreeControllerSettings,
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) =>
    JSON.stringify(current.pageControllerSettings[draftKey]) === JSON.stringify(settings)
      ? current
      : { ...current, pageControllerSettings: { ...current.pageControllerSettings, [draftKey]: settings } });
}

/** What an Area says about being found right now: this session's answer, or the one it arrived with. */
export function readPhiBuilderEffectiveAreaMeta(
  state: Pick<PhiDeveloperBuilderWorkspaceState, "areaMetaDrafts" | "areaMeta">,
  area: string,
): PhiAreaMeta | null {
  const draft = state.areaMetaDrafts?.[area];
  return draft !== undefined ? draft : state.areaMeta?.[area] ?? null;
}

/**
 * The Area's SEO answers, as the Builder is editing them.
 *
 * Written key by key rather than whole, because the two switches are answered one at a time and the
 * one nobody touched must keep saying what it said.
 */


/**
 * The Area's SEO answers put back as they were, which the merging setter above cannot do.
 *
 * Editing answers one switch at a time and merges; undo restores a whole state, including the state of
 * never having been asked. Same distinction as the root route: `undefined` removes the entry, `null`
 * is an Area that stated it has nothing to say.
 */
export function restorePhiDeveloperBuilderAreaMeta(
  area: PhiDeveloperBuilderArea,
  meta: PhiAreaMeta | null | undefined,
) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
    const next = { ...current.areaMetaDrafts };
    if (meta === undefined) {
      delete next[area];
    } else {
      next[area] = meta;
    }
    return { ...current, areaMetaDrafts: next };
  });
}

export function mergePhiDeveloperRegionDrafts(drafts: Record<string, PhiDeveloperBuilderRegionDraft>) {
  builderRegionDraftStore.patch("default", (current) => {
    const hasChanges = Object.entries(drafts).some(([draftKey, draft]) =>
      !Object.is(current[draftKey], draft),
    );

    return hasChanges
      ? {
          ...current,
          ...drafts,
        }
      : current;
  });
}

export function mergePhiDeveloperPageMetaDrafts(
  area: PhiDeveloperBuilderArea,
  drafts: Record<string, PhiDeveloperBuilderPageMetaDraft>,
) {
  void area;
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
    let hasChanges = false;
    const missingDrafts: Record<string, PhiDeveloperBuilderPageMetaDraft> = {};

    for (const [draftKey, draft] of Object.entries(drafts)) {
      if (current.pageMetaDrafts[draftKey] == null) {
        missingDrafts[draftKey] = draft;
        hasChanges = true;
      }
    }

    if (!hasChanges) {
      return current;
    }

    return {
      ...current,
      pageMetaDrafts: {
        ...current.pageMetaDrafts,
        ...missingDrafts,
      },
    };
  });
}

export function mergePhiDeveloperDeletedPageDrafts(
  area: PhiDeveloperBuilderArea,
  drafts: Record<string, boolean>,
) {
  void area;
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
    let hasChanges = false;
    const nextDrafts = { ...current.deletedPageDrafts };

    for (const [draftKey, deleted] of Object.entries(drafts)) {
      if (nextDrafts[draftKey] !== deleted) {
        nextDrafts[draftKey] = deleted;
        hasChanges = true;
      }
    }

    return hasChanges
      ? {
          ...current,
          deletedPageDrafts: nextDrafts,
        }
      : current;
  });
}

function subscribeToNothing() {
  return () => {};
}

function subscribeToRegionDrafts(listener: () => void) {
  return builderRegionDraftStore.subscribe("default", listener);
}

/**
 * Every region draft. With `follow` off the caller is not rendered for a draft that changes; a render
 * it gets for another reason still reads the drafts as they are then.
 */
export function usePhiDeveloperRegionDrafts(follow = true) {
  return useSyncExternalStore(
    follow ? subscribeToRegionDrafts : subscribeToNothing,
    () => builderRegionDraftStore.getSnapshot("default"),
    () => builderRegionDraftStore.getHydrationSnapshot("default"),
  );
}

export function usePhiDeveloperRegionDraft(draftKey: string) {
  return builderRegionDraftStore.useStoreSelector("default", (drafts) => drafts[draftKey] ?? null);
}

/**
 * A derived reading of the region drafts. The caller renders when the selected value changes and not
 * when any draft does -- which is what a Canvas asking "which of my drafts are missing" needs, and what
 * subscribing to the whole map could not give it.
 */
export function usePhiDeveloperRegionDraftsValue<TSelected>(
  selector: (drafts: Record<string, PhiDeveloperBuilderRegionDraft>) => TSelected,
) {
  return builderRegionDraftStore.useStoreSelector("default", selector);
}

/*
 * The Builder's state is one per workspace host, not one per Area (`PHI_WORKSPACE_CATALOG_SCOPE`). What
 * belongs to an Area is keyed by Area inside it -- its Module selection, its Page catalog, its meta, its
 * drafts -- and which Area is open is the catalog's `area`. A scope per Area was promised once and never
 * used: every caller passed "public".
 */
let mergedWorkspaceSnapshot: {
  tool: PhiDeveloperBuilderState;
  catalog: PhiWorkspaceCatalogState;
  merged: PhiDeveloperBuilderWorkspaceState;
} | null = null;

/**
 * Merging on every read would hand `useSyncExternalStore` a new object each time and never settle, so
 * the merged view is kept until one of the two sources actually changes.
 */
function readMergedWorkspaceSnapshot(): PhiDeveloperBuilderWorkspaceState {
  const tool = builderWorkspaceStore.getSnapshot(PHI_WORKSPACE_CATALOG_SCOPE);
  const catalog = phiWorkspaceCatalogStore.getSnapshot(PHI_WORKSPACE_CATALOG_SCOPE);
  const cached = mergedWorkspaceSnapshot;
  if (cached && Object.is(cached.tool, tool) && Object.is(cached.catalog, catalog)) {
    return cached.merged;
  }
  const merged = { ...tool, ...catalog };
  mergedWorkspaceSnapshot = { tool, catalog, merged };
  return merged;
}

/** The whole merged view, for the few places that work with the state as one object. */
export function usePhiDeveloperBuilderWorkspaceState(): PhiDeveloperBuilderWorkspaceState {
  return usePhiDeveloperBuilderStateValue((state) => state);
}

let mergedHydrationSnapshot: PhiDeveloperBuilderWorkspaceState | null = null;

/** Hydration must render what the server rendered, so it merges the two hydration values, not the live ones. */
function readMergedHydrationSnapshot(): PhiDeveloperBuilderWorkspaceState {
  mergedHydrationSnapshot ??= {
    ...builderWorkspaceStore.getHydrationSnapshot(PHI_WORKSPACE_CATALOG_SCOPE),
    ...phiWorkspaceCatalogStore.getHydrationSnapshot(PHI_WORKSPACE_CATALOG_SCOPE),
  };
  return mergedHydrationSnapshot;
}

type SelectedSnapshot<TSelected> = {
  source: PhiDeveloperBuilderWorkspaceState;
  selector: (state: PhiDeveloperBuilderWorkspaceState) => TSelected;
  selected: TSelected;
};

// One function for every render: an inline one resubscribes both stores each time.
function subscribeToBuilderStores(listener: () => void) {
  const unsubscribeTool = builderWorkspaceStore.subscribe(PHI_WORKSPACE_CATALOG_SCOPE, listener);
  const unsubscribeCatalog = phiWorkspaceCatalogStore.subscribe(PHI_WORKSPACE_CATALOG_SCOPE, listener);
  return () => {
    unsubscribeTool();
    unsubscribeCatalog();
  };
}

export function usePhiDeveloperBuilderStateValue<TSelected>(
  selector: (state: PhiDeveloperBuilderWorkspaceState) => TSelected,
) {
  /*
   * Cached on the source and on the selector, as `components/state/scoped-state-store.ts` does. Keyed
   * on the source alone, a selector that changed while the store did not -- a region key, a node id, a
   * target Area carried in its closure -- kept answering with what the previous one selected. An
   * inline selector is new each render, so it runs once per render; within one render every read
   * agrees, which is what `useSyncExternalStore` needs.
   */
  const selectedRef = useRef<SelectedSnapshot<TSelected> | null>(null);
  const selectedHydrationRef = useRef<SelectedSnapshot<TSelected> | null>(null);
  const select = (
    ref: typeof selectedRef,
    source: PhiDeveloperBuilderWorkspaceState,
  ) => {
    const cached = ref.current;
    if (cached && Object.is(cached.source, source) && cached.selector === selector) {
      return cached.selected;
    }
    const selected = selector(source);
    ref.current = { source, selector, selected };
    return selected;
  };
  return useSyncExternalStore(
    subscribeToBuilderStores,
    () => select(selectedRef, readMergedWorkspaceSnapshot()),
    () => select(selectedHydrationRef, readMergedHydrationSnapshot()),
  );
}

export function getPhiDeveloperRegionDraftsSnapshot() {
  return builderRegionDraftStore.getSnapshot("default");
}

export function getPhiDeveloperBuilderStateSnapshot(): PhiDeveloperBuilderWorkspaceState {
  return readMergedWorkspaceSnapshot();
}

/*
 * The Builder's own actions on its tool state.
 *
 * Everything that writes the tool store (`builderWorkspaceStore`) is in this file, by name: what a
 * caller wants -- open a Page, show the Inspector, take the next node id -- not a patch of whatever
 * fields it holds. Forty-two writes in nine files did this before, and the selection wrote an Area and a
 * Page into a store whose merged view always took both from the catalog.
 * `scripts/validate-builder-store-ownership.mjs` keeps it in one place.
 */

/** Opens a Page of an Area: the catalog says what is open, the selection starts at the Page itself. */
export function openPhiBuilderPage(area: PhiDeveloperBuilderArea, pageKey: string) {
  openPhiWorkspacePage(area, pageKey);
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) =>
    resetPhiBuilderSelectionToPage(current, pageKey));
}

/** Opens a Page of the Area that is open. */
export function openPhiBuilderPageInOpenArea(pageKey: string) {
  setPhiWorkspacePageKey(pageKey);
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) =>
    resetPhiBuilderSelectionToPage(current, pageKey));
}

/** Points the selection at a Page the catalog opened by itself, leaving the rest of the tool as it is. */
export function selectPhiBuilderPageNode(pageKey: string) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({ ...current, nodeKey: `page:${pageKey}` }));
}

function setToolField<K extends keyof PhiDeveloperBuilderState>(key: K, value: PhiDeveloperBuilderState[K]) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) =>
    (Object.is(current[key], value) ? current : { ...current, [key]: value }));
}

export function setPhiBuilderCommandWorkspace(commandWorkspace: PhiDeveloperBuilderCommandWorkspace) {
  setToolField("commandWorkspace", commandWorkspace);
}

export function setPhiBuilderMode(builderMode: PhiDeveloperBuilderMode) {
  setToolField("builderMode", builderMode);
}

export function setPhiBuilderDebugScaffold(debugScaffold: boolean) {
  setToolField("debugScaffold", debugScaffold);
}

export function setPhiBuilderInspectorOpen(inspectorOpen: boolean) {
  setToolField("inspectorOpen", inspectorOpen);
}

export function setPhiBuilderSelectedLayoutAnchor(anchor: PhiAnchorWidgetPlacement) {
  setToolField("selectedLayoutAnchor", anchor);
}

/** A Page's meta as edited, laid over what its draft held. */
export function setPhiBuilderPageMetaDraft(draftKey: string, meta: PhiDeveloperBuilderPageMetaDraft) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    pageMetaDrafts: {
      ...current.pageMetaDrafts,
      [draftKey]: { ...(current.pageMetaDrafts[draftKey] ?? {}), ...meta },
    },
  }));
}

/** A Page created in the Builder: its meta, and that it is not deleted. */
export function startPhiBuilderNewPageDrafts(input: {
  metaDraftKey: string;
  meta: PhiDeveloperBuilderPageMetaDraft;
  deleteDraftKey: string;
}) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    pageMetaDrafts: { ...current.pageMetaDrafts, [input.metaDraftKey]: input.meta },
    deletedPageDrafts: { ...current.deletedPageDrafts, [input.deleteDraftKey]: false },
  }));
}

/** A Page marked for deletion with the next save. */
export function markPhiBuilderPageDeleted(deleteDraftKey: string) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    deletedPageDrafts: { ...current.deletedPageDrafts, [deleteDraftKey]: true },
  }));
}

/**
 * The Areas whose Module selection has unsaved edits, kept as Builder tool state so the Modules
 * workspace commands know which Areas a site-wide save or publish has to reach. Undo does not clear
 * an Area from here -- a save of an unchanged selection is a no-op draft, while a missed Area would
 * silently publish stale state.
 */
export function markPhiBuilderModuleAreasDirty(areas: readonly PhiDeveloperBuilderArea[]) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (tool) => {
    const next = new Set(tool.modulesDirtyAreas ?? []);
    for (const area of areas) next.add(area);
    return next.size === (tool.modulesDirtyAreas ?? []).length ? tool : { ...tool, modulesDirtyAreas: [...next] };
  });
}

/** An Area whose Module draft was replaced elsewhere: the server's selection is the one to hold again. */
export function unmarkPhiBuilderModuleArea(area: PhiDeveloperBuilderArea) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (tool) =>
    tool.modulesDirtyAreas?.includes(area)
      ? { ...tool, modulesDirtyAreas: tool.modulesDirtyAreas.filter((dirty) => dirty !== area) }
      : tool);
}

export function clearPhiBuilderModuleAreasDirty() {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (tool) =>
    (tool.modulesDirtyAreas?.length ?? 0) === 0 ? tool : { ...tool, modulesDirtyAreas: [] });
}

const EMPTY_SIGNAL_WIRING_SESSION: PhiDeveloperBuilderState["signalWiring"] = {
  senderAddress: null,
  senderCapabilityId: null,
  receiverAddress: null,
  receiverCapabilityId: null,
  fieldKey: null,
};

function readWiringValue(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

/** What the wiring dialog has chosen so far; a value that moved drops everything chosen below it. */
export function patchPhiBuilderSignalWiringSession(values: Record<string, unknown>) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
    const senderAddress = readWiringValue(values.senderAddress) ?? current.signalWiring.senderAddress;
    // A cascade only holds if the values below the one that moved are dropped: keeping a capability that
    // belongs to the previous endpoint would build a route the runtime silently ignores.
    const senderChanged = senderAddress !== current.signalWiring.senderAddress;
    const senderCapabilityId = senderChanged
      ? null
      : readWiringValue(values.senderCapabilityId) ?? current.signalWiring.senderCapabilityId;
    const capabilityChanged = senderCapabilityId !== current.signalWiring.senderCapabilityId;
    const receiverAddress = senderChanged || capabilityChanged
      ? null
      : readWiringValue(values.receiverAddress) ?? current.signalWiring.receiverAddress;
    const receiverChanged = receiverAddress !== current.signalWiring.receiverAddress;
    return {
      ...current,
      signalWiring: {
        senderAddress,
        senderCapabilityId,
        receiverAddress,
        receiverCapabilityId: senderChanged || capabilityChanged || receiverChanged
          ? null
          : readWiringValue(values.receiverCapabilityId) ?? current.signalWiring.receiverCapabilityId,
        // The field belongs to the receiver's input, so it falls with everything above it.
        fieldKey: senderChanged || capabilityChanged || receiverChanged
          ? null
          : readWiringValue(values.fieldKey) ?? current.signalWiring.fieldKey,
      },
    };
  });
}

export function resetPhiBuilderSignalWiringSession() {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    signalWiring: { ...EMPTY_SIGNAL_WIRING_SESSION },
  }));
}

/**
 * What a save or read answered about the Draft a region stands on. A later answer for the same revision
 * never moves the version or the node sequence back.
 */
export function storePhiBuilderDraftAllocation(allocationKey: string, saved: PhiDeveloperBuilderDraftAllocation) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
    const currentAllocation = current.draftAllocations[allocationKey];
    const sameRevision = currentAllocation?.revisionId === saved.revisionId;
    return {
      ...current,
      draftAllocations: {
        ...current.draftAllocations,
        [allocationKey]: {
          revisionId: saved.revisionId,
          version: sameRevision ? Math.max(currentAllocation.version, saved.version) : saved.version,
          nextNodeSequence: sameRevision
            ? Math.max(currentAllocation.nextNodeSequence, saved.nextNodeSequence)
            : saved.nextNodeSequence,
          sourcePreset: saved.sourcePreset,
        },
      },
    };
  });
}

export function clearPhiBuilderDraftAllocation(allocationKey: string) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
    if (!current.draftAllocations[allocationKey]) return current;
    const draftAllocations = { ...current.draftAllocations };
    delete draftAllocations[allocationKey];
    return { ...current, draftAllocations };
  });
}

/** A successful revision action supersedes the canvas and undo history of just that draft. */
export function invalidatePhiBuilderDraftContext(scope:
  | { workspace: "structure"; area: PhiDeveloperBuilderArea }
  | { workspace: "pages"; area: PhiDeveloperBuilderArea; pageKey: string }
  | { workspace: "navigation"; area: PhiDeveloperBuilderArea; navKey: string },
) {
  const context = createPhiBuilderHistoryContext(scope);
  builderDraftContextGenerations.set(context, getPhiBuilderDraftContextGeneration(context) + 1);
  if (scope.workspace === "navigation") {
    clearPhiBuilderNavigationDraft(scope.navKey);
    phiBuilderHistory.clear(context);
    return;
  }
  const { area, workspace } = scope;
  const pageKey = workspace === "pages" ? scope.pageKey : null;
  const regions = workspace === "pages" ? PHI_BUILDER_PAGE_REGION_KEYS : PHI_BUILDER_SHELL_REGION_KEYS;
  restorePhiDeveloperRegionDrafts(Object.fromEntries(
    regions.map((region) => [getPhiBuilderRegionDraftKey(area, region, pageKey), null]),
  ));

  if (pageKey === null) {
    setPhiDeveloperBuilderAreaRootRoute(area, undefined);
    restorePhiDeveloperBuilderAreaMeta(area, undefined);
  } else {
    const metaKey = getPhiBuilderPageDraftKey(area, "page_meta", pageKey);
    const deleteKey = getPhiBuilderPageDraftKey(area, "page_delete", pageKey);
    builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
      const pageMetaDrafts = { ...current.pageMetaDrafts };
      const deletedPageDrafts = { ...current.deletedPageDrafts };
      const pageControllerSettings = { ...current.pageControllerSettings };
      delete pageMetaDrafts[metaKey];
      delete deletedPageDrafts[deleteKey];
      delete pageControllerSettings[metaKey];
      return { ...current, pageMetaDrafts, deletedPageDrafts, pageControllerSettings };
    });
  }

  clearPhiBuilderDraftAllocation(createPhiBuilderDraftAllocationKey(
    area,
    pageKey ?? "",
    workspace === "pages" ? "page" : "area",
  ));
  phiBuilderHistory.clear(context);
}

/** Takes the next node sequence of a Draft, answering the allocation it was taken from. */
export function takePhiBuilderDraftNodeSequence(allocationKey: string): PhiDeveloperBuilderDraftAllocation {
  const allocation = builderWorkspaceStore.getSnapshot(PHI_WORKSPACE_CATALOG_SCOPE).draftAllocations[allocationKey];
  if (!allocation) {
    throw new Error(`Missing Draft allocation state for "${allocationKey}".`);
  }
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({
    ...current,
    draftAllocations: {
      ...current.draftAllocations,
      [allocationKey]: { ...allocation, nextNodeSequence: allocation.nextNodeSequence + 1 },
    },
  }));
  return allocation;
}

/**
 * Puts a workspace snapshot back, each field into the store it lives in: the catalog's into the
 * catalog, the Builder's here. An undo used to patch both stores from the command controller.
 */
/** Puts Page meta drafts back as a history step recorded them; `null` is a Page that had none. */
export function restorePhiBuilderPageMetaDrafts(drafts: Record<string, PhiDeveloperBuilderPageMetaDraft | null>) {
  builderWorkspaceStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => {
    const pageMetaDrafts = { ...current.pageMetaDrafts };
    for (const [draftKey, meta] of Object.entries(drafts)) {
      if (meta == null) delete pageMetaDrafts[draftKey];
      else pageMetaDrafts[draftKey] = meta;
    }
    return { ...current, pageMetaDrafts };
  });
}
