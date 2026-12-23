"use client";

import { flattenPhiPresetPages } from "../page-tree-walk";
import { useMemo, useRef, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";

import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { resolvePhiBuilderAreaAsCmsArea } from "../../../../constants/cms-areas";
import { createPhiDraftCmsInstanceId, type PhiCmsInstanceId } from "../../../../types/cms-instance-id";
import type {
  PhiTableProviderMutationRequest,
  PhiTableProviderQueryRequest,
  PhiTableProviderMutationResult,
  PhiTableRowIdentity,
} from "../../../../types/table-widget";
import { PhiTableProviderClient, type PhiTableProviderRegistration } from "../../../../components/widgets/client/shared/phi-table-provider";
import { createPhiBuilderHistoryContext, phiBuilderHistory } from "../history";
import {
  loadPhiBuilderNavigationDraft,
  loadPhiBuilderNavigationScope,
  savePhiBuilderNavigationDraft,
} from "../navigation-persistence";
import { PHI_BUILDER_NAVIGATION_KEY_SEARCH_PARAM } from "../../../../helpers/cms-scope-search-params";
import {
  getPhiBuilderDraftContextGeneration,
  getPhiDeveloperBuilderStateSnapshot,
  usePhiDeveloperBuilderStateValue,
} from "../developer-workspace-store";
import {
  getPhiBuilderNavigationDraftSnapshot,
  setPhiBuilderNavigationDraft,
  updatePhiBuilderNavigationDraft,
  usePhiBuilderNavigationDraft,
} from "../navigation-store";
import {
  createPhiBuilderCustomNavigationSurface,
  formatPhiBuilderNavigationScopeKey,
  normalizePhiBuilderNavigationLocalKey,
  requirePhiBuilderNavigationScopeKey,
  resolvePhiBuilderNavigationSurface,
  type PhiBuilderNavigationItem,
  type PhiBuilderNavigationTree,
} from "../../../../helpers/cms-navigation-catalog";
import {
  parsePhiBuilderNavigationFolderDragSourceKey,
  parsePhiBuilderNavigationPageDragSourceKey,
  resolvePhiBuilderNavigationWidgetNavKey,
} from "../navigation-widget-runtime";
import { resolvePhiBuilderActivePageCatalog, type PhiPresetPageNode } from "../../../../helpers/cms-page-catalog";
import { resolvePhiBuilderNavigationTargetPath } from "../../../../helpers/cms-paths";
import { createPhiBuilderNavigationPathContext } from "../navigation-path-context";
import {
  applyPhiBuilderNavigationFolderTargets,
  findPhiBuilderNavigationFolderChoice,
  listPhiBuilderNavigationFolderChoices,
  refreshPhiBuilderNavigationFolderAddresses,
  resolvePhiBuilderNavigationFolderAddress,
} from "../navigation-folder-address";
import type { PhiPageReference } from "../../../../types/references";
import { PHI_BUILDER_NAVIGATION_DND_TYPE_PAGE } from "../../../../constants/builder-navigation-dnd";
import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../../../../plugins/runtime-modules/builder/data-providers";
import { isPhiExternalHref } from "../../../../helpers/external-href";
import { createPhiPageUri, readPhiInternalReference } from "../../../../types/references";
import {
  buildPhiBuilderNavigationContainerFromCatalogFolder,
  findPhiBuilderCatalogNode,
} from "../navigation-folder-drop";
import { addPhiWorkspaceNavigationSurface } from "../workspace-catalog-actions";

type LoadedNavigation = { navKey: string; generation: number; navigation: PhiBuilderNavigationTree };
/**
 * The "404" choice of the Path cell. On a container it is how a folder address is cleared, and what a
 * choice that is no longer a direct child reads as; on a page link it is what a deleted target reads as,
 * shown but not chosen, because a link is meant to lead somewhere.
 */
const PHI_NAVIGATION_NOT_FOUND_CHOICE = "@phi/not-found";
const PHI_NAVIGATION_NOT_FOUND_LABEL = "404";

function resolveNavigationTableType(item: PhiBuilderNavigationItem) {
  return item.kind === "link" && item.external === true ? "external" : item.kind;
}

type NavigationPathContext = ReturnType<typeof createPhiBuilderNavigationPathContext>;

function flattenNavigationRows(
  items: readonly PhiBuilderNavigationItem[],
  moduleTitles: ReadonlyMap<string, string>,
  paths: NavigationPathContext,
  parentId: PhiTableRowIdentity | null = null,
  hiddenByAncestor = false,
): Record<string, unknown>[] {
  const pagePaths = paths.pagePaths;
  return items.flatMap((item) => {
    const pageTarget = item.targetReference ? pagePaths.get(item.targetReference) : null;
    const sitePageLink = item.kind === "link" && item.source === "custom" && item.external !== true &&
      Boolean(item.targetReference);
    const externalLink = item.kind === "link" && item.source === "custom" && item.external === true;
    const deletedTarget = Boolean(item.targetReference) &&
      (item.targetDeleted === true || pageTarget?.deleted === true || !pageTarget);
    const folderChoices = item.kind === "container"
      ? listPhiBuilderNavigationFolderChoices(item, paths.resolveLinkPath)
      : [];
    return [{
    id: item.id,
    parentId,
    canAcceptChildren: item.kind === "container",
    icon: item.icon ?? "",
    label: item.label,
    navigationType: resolveNavigationTableType(item),
    origin: item.ownerModuleId ? moduleTitles.get(item.ownerModuleId) ?? item.ownerModuleId : "Site",
    href: item.kind === "container"
      ? findPhiBuilderNavigationFolderChoice(item, paths.resolveLinkPath)?.value ?? PHI_NAVIGATION_NOT_FOUND_CHOICE
      : deletedTarget
        ? PHI_NAVIGATION_NOT_FOUND_CHOICE
        : sitePageLink
          ? item.targetReference
          : pageTarget?.path ?? item.href ?? "",
    hrefOptions: item.kind === "container"
      ? [
          { value: PHI_NAVIGATION_NOT_FOUND_CHOICE, label: PHI_NAVIGATION_NOT_FOUND_LABEL },
          ...folderChoices.map((choice) => ({ value: choice.value, label: paths.displayAddress(choice.label) })),
        ]
      : sitePageLink
        ? [
            ...(deletedTarget
              ? [{ value: PHI_NAVIGATION_NOT_FOUND_CHOICE, label: PHI_NAVIGATION_NOT_FOUND_LABEL, disabled: true }]
              : []),
            ...paths.pageOptions,
          ]
        : null,
    // A deleted target stays editable: choosing a live Page is how the link is repaired.
    hrefEditable: item.kind === "container" || externalLink || sitePageLink,
    targetDeleted: item.targetDeleted === true || pageTarget?.deleted === true,
    source: item.source,
    hidden: item.hidden,
    hiddenByAncestor,
    external: item.external === true,
    // A Module entry's new-tab choice is the Module's: an item override carries no `newTab`.
    newTabEditable: item.kind === "link" && item.source === "custom",
    newTab: item.newTab === true,
  }, ...flattenNavigationRows(
    item.children,
    moduleTitles,
    paths,
    item.id,
    hiddenByAncestor || item.hidden,
  )];
  });
}

function findNavigationItem(items: readonly PhiBuilderNavigationItem[], id: string): PhiBuilderNavigationItem | null {
  for (const item of items) {
    if (item.id === id) return item;
    const child = findNavigationItem(item.children, id);
    if (child) return child;
  }
  return null;
}

function updateNavigationItem(
  items: readonly PhiBuilderNavigationItem[],
  id: string,
  patch: (item: PhiBuilderNavigationItem) => PhiBuilderNavigationItem,
): PhiBuilderNavigationItem[] {
  return items.map((item) => item.id === id
    ? patch(item)
    : { ...item, children: updateNavigationItem(item.children, id, patch) });
}

function extractNavigationItem(
  items: readonly PhiBuilderNavigationItem[],
  id: string,
): { items: PhiBuilderNavigationItem[]; item: PhiBuilderNavigationItem | null } {
  let extracted: PhiBuilderNavigationItem | null = null;
  const next: PhiBuilderNavigationItem[] = [];
  for (const item of items) {
    if (item.id === id) {
      extracted = item;
      continue;
    }
    const childResult: { items: PhiBuilderNavigationItem[]; item: PhiBuilderNavigationItem | null } | null =
      extracted ? null : extractNavigationItem(item.children, id);
    if (childResult?.item) {
      extracted = childResult.item;
      next.push({ ...item, children: childResult.items });
    } else {
      next.push(item);
    }
  }
  return { items: next, item: extracted };
}

function insertNavigationItem(
  items: readonly PhiBuilderNavigationItem[],
  parentId: string | null,
  beforeId: string | null,
  afterId: string | null,
  item: PhiBuilderNavigationItem,
): PhiBuilderNavigationItem[] {
  if (parentId) {
    // A parent that is gone would leave the tree as it was, and a moved item -- already taken out -- lost.
    if (!findNavigationItem(items, parentId)) {
      throw new Error(`Navigation parent "${parentId}" does not exist.`);
    }
    return updateNavigationItem(items, parentId, (parent) => {
      if (parent.kind !== "container") throw new Error("Navigation target cannot contain children.");
      return { ...parent, children: insertNavigationItem(parent.children, null, beforeId, afterId, item) };
    });
  }
  // The Table rule (`movePhiTableBindingRows`): before the one it lands before, else just after the other.
  const next = [...items];
  const beforeIndex = beforeId ? next.findIndex((candidate) => candidate.id === beforeId) : -1;
  const afterIndex = afterId ? next.findIndex((candidate) => candidate.id === afterId) : -1;
  const index = beforeIndex >= 0 ? beforeIndex : afterIndex >= 0 ? afterIndex + 1 : next.length;
  next.splice(index, 0, item);
  return next;
}

function removeNavigationItemForAction(items: readonly PhiBuilderNavigationItem[], id: string) {
  return items.flatMap((item): PhiBuilderNavigationItem[] => {
    if (item.id === id) return item.kind === "container" ? item.children : [];
    return [{ ...item, children: removeNavigationItemForAction(item.children, id) }];
  });
}

function createNavigationItem(
  id: PhiBuilderNavigationItem["id"],
  kind: "link" | "container" | "separator",
): PhiBuilderNavigationItem {
  if (kind === "separator") return {
    id, source: "custom", ownerModuleId: null, kind: "separator", label: "Separator",
    href: null, icon: null, hidden: false, children: [],
  };
  if (kind === "container") return {
    id, source: "custom", ownerModuleId: null, kind: "container", label: "Container",
    href: null, icon: null, hidden: false, children: [],
  };
  return {
    id, source: "custom", ownerModuleId: null, kind: "link",
    label: "External link", href: "https://", icon: null, hidden: false,
    external: true, newTab: false, children: [],
  };
}

/**
 * A link to the Page that was dragged in, out of whichever Area it was dragged from.
 *
 * `targetArea` is written only when the two differ, because absent means "this Area" and that is nearly
 * every link. Recording it is what makes a cross-Area link survive: the reference alone says which Page,
 * never where to look for it, and every reader after this point would have looked here.
 */
function createPageNavigationItem(
  id: PhiBuilderNavigationItem["id"],
  area: Parameters<typeof resolvePhiBuilderNavigationTargetPath>[0],
  navigationArea: Parameters<typeof resolvePhiBuilderNavigationTargetPath>[0],
  reference: string,
  pages: readonly PhiPresetPageNode[],
): PhiBuilderNavigationItem | null {
  const parsed = readPhiInternalReference(reference);
  const pageReference = parsed?.kind === "page" ? parsed.reference : null;
  const page = pageReference
    ? flattenPhiPresetPages(pages).find((candidate) => candidate.reference === pageReference)
    : null;
  return page ? {
    id, source: "custom", ownerModuleId: null, kind: "link", label: page.title,
    href: resolvePhiBuilderNavigationTargetPath(area, page.key, pages),
    targetReference: pageReference!,
    ...(area === navigationArea ? {} : { targetArea: area }),
    targetDeleted: page.tombstoned === true,
    icon: null,
    hidden: false, children: [],
  } : null;
}

export function PhiBuilderNavigationTableProviderClient({ children }: { children: ReactNode }) {
  const searchParams = useSearchParams();
  const navigationSearchValue = searchParams.get(PHI_BUILDER_NAVIGATION_KEY_SEARCH_PARAM);
  /*
   * Only what the rows are built from is subscribed to. A new registration re-queries every table bound
   * to this provider, and subscribed to the whole state it was renewed by every selection, every open
   * Inspector and every slider step -- each one a reload of the navigation. The functions below read the
   * state snapshot when they run; these subscriptions only say when a change is worth a new registration.
   */
  const area = usePhiDeveloperBuilderStateValue((state) => state.area);
  const customPages = usePhiDeveloperBuilderStateValue((state) => state.customPages);
  const modulePresetPagesByArea = usePhiDeveloperBuilderStateValue((state) => state.modulePresetPagesByArea);
  const persistedPageCatalogByArea = usePhiDeveloperBuilderStateValue((state) => state.persistedPageCatalogByArea);
  const navigationSurfacesByArea = usePhiDeveloperBuilderStateValue((state) => state.navigationSurfacesByArea);
  const activeNavigationKey = resolvePhiBuilderNavigationWidgetNavKey(
    undefined,
    navigationSearchValue,
    area,
  );
  const activeNavigationDraft = usePhiBuilderNavigationDraft(activeNavigationKey);
  const loaded = useRef(new Map<string, LoadedNavigation>());
  const loading = useRef(new Map<string, Promise<PhiBuilderNavigationTree>>());
  const allocationInitializations = useRef(new Map<string, Promise<void>>());
  const initializedHistoryScopes = useRef(new Set<string>());

  const registration = useMemo<PhiTableProviderRegistration>(() => {
    const resolveScope = (params?: Record<string, unknown>) => {
      const state = getPhiDeveloperBuilderStateSnapshot();
      const requestedNavKey = typeof params?.navKey === "string" ? params.navKey : navigationSearchValue;
      const navKey = resolvePhiBuilderNavigationWidgetNavKey(undefined, requestedNavKey ?? null, state.area);
      const surfaces = state.navigationSurfacesByArea[state.area];
      if (!surfaces) throw new Error("Navigation surfaces are not loaded.");
      return {
        state,
        navKey,
        descriptorSurface: resolvePhiBuilderNavigationSurface(surfaces, navKey),
      };
    };

    const readNavigation = async (params?: Record<string, unknown>) => {
      const scope = resolveScope(params);
      const draft = getPhiBuilderNavigationDraftSnapshot(scope.navKey) ??
        (scope.navKey === activeNavigationKey ? activeNavigationDraft : null);
      if (draft) return { ...scope, navigation: draft };
      // A revision action replaces the editing context, and with it the tree read before it.
      const generation = getPhiBuilderDraftContextGeneration(createPhiBuilderHistoryContext({
        workspace: "navigation",
        area: scope.state.area,
        navKey: scope.navKey,
      }));
      const cached = loaded.current.get(scope.navKey);
      if (cached?.generation === generation) return { ...scope, navigation: cached.navigation };
      let pending = loading.current.get(scope.navKey);
      if (!pending) {
        pending = loadPhiBuilderNavigationScope(scope.navKey, scope.descriptorSurface)
          .then((result) => {
            if (result.draftRevisionId != null) setPhiBuilderNavigationDraft(scope.navKey, result.navigation);
            else loaded.current.set(scope.navKey, { navKey: scope.navKey, generation, navigation: result.navigation });
            if (!initializedHistoryScopes.current.has(scope.navKey)) {
              initializedHistoryScopes.current.add(scope.navKey);
              phiBuilderHistory.clear(createPhiBuilderHistoryContext({
                workspace: "navigation",
                area: scope.state.area,
                navKey: scope.navKey,
              }));
            }
            return result.navigation;
          })
          .finally(() => loading.current.delete(scope.navKey));
        loading.current.set(scope.navKey, pending);
      }
      return { ...scope, navigation: await pending };
    };

    const writeNavigation = (scope: Awaited<ReturnType<typeof readNavigation>>, items: PhiBuilderNavigationItem[]) => {
      // Every edit can move a container's children, so the stored folder addresses follow them here.
      const refreshed = refreshPhiBuilderNavigationFolderAddresses(
        items,
        createPhiBuilderNavigationPathContext(scope.state).resolveLinkPath,
      );
      const navigation = { ...scope.navigation, key: requirePhiBuilderNavigationScopeKey(scope.navKey), items: refreshed };
      loaded.current.delete(scope.navKey);
      // A tree read without a draft is not in the store yet, and undo takes what the store held.
      if (!getPhiBuilderNavigationDraftSnapshot(scope.navKey)) {
        setPhiBuilderNavigationDraft(scope.navKey, scope.navigation);
      }
      setPhiBuilderNavigationDraft(scope.navKey, navigation, {
        history: {
          context: createPhiBuilderHistoryContext({ workspace: "navigation", area: scope.state.area, navKey: scope.navKey }),
          action: { key: "changeNavigation", subject: navigation.label?.trim() || navigation.key },
        },
      });
      return navigation;
    };

    const allocateItem = async (scope: Awaited<ReturnType<typeof readNavigation>>) => {
      let navigation = getPhiBuilderNavigationDraftSnapshot(scope.navKey) ?? scope.navigation;
      if (!navigation.draftAllocation) {
        let pending = allocationInitializations.current.get(scope.navKey);
        if (!pending) {
          pending = (async () => {
            const current = getPhiBuilderNavigationDraftSnapshot(scope.navKey) ?? scope.navigation;
            if (current.draftAllocation) return;
            const persistedDraft = await loadPhiBuilderNavigationDraft(scope.navKey, scope.descriptorSurface);
            const allocation = persistedDraft?.navigation.draftAllocation ?? null;
            // A Draft saved here is the new base; one somebody else opened leaves the base, so a save is refused.
            const saved = allocation ? null : await savePhiBuilderNavigationDraft(current);
            const resolvedAllocation = saved
              ? { revisionId: saved.revisionId, nextNodeSequence: saved.nextNodeSequence }
              : allocation;
            updatePhiBuilderNavigationDraft(scope.navKey, (latest) => ({
              ...(latest ?? persistedDraft?.navigation ?? current),
              draftAllocation: resolvedAllocation,
              ...(saved ? { baseRevisionId: saved.revisionId } : {}),
            }));
          })().finally(() => allocationInitializations.current.delete(scope.navKey));
          allocationInitializations.current.set(scope.navKey, pending);
        }
        await pending;
      }
      let id: PhiCmsInstanceId | null = null;
      navigation = updatePhiBuilderNavigationDraft(scope.navKey, (current) => {
        const active = current ?? navigation;
        const allocation = active.draftAllocation;
        if (!allocation) {
          throw new Error(`Navigation Draft "${scope.navKey}" has no allocation state.`);
        }
        id = createPhiDraftCmsInstanceId({
          domain: "navigation",
          draftRevisionId: allocation.revisionId,
          sequence: allocation.nextNodeSequence,
        });
        return {
          ...active,
          draftAllocation: { ...allocation, nextNodeSequence: allocation.nextNodeSequence + 1 },
        };
      });
      if (!id) throw new Error(`Navigation Draft "${scope.navKey}" failed to allocate an item id.`);
      return {
        id,
        scope: { ...scope, navigation },
      };
    };

    const query = async (request: PhiTableProviderQueryRequest) => {
      if (request.resourceKey !== "navigationItems") throw new Error("Unknown Navigation Table resource.");
      const scope = await readNavigation(request.params);
      const moduleTitles = new Map(scope.state.runtimeModuleDefinitions.map((module) => [module.moduleId, module.title]));
      const rows = flattenNavigationRows(scope.navigation.items, moduleTitles, createPhiBuilderNavigationPathContext(scope.state));
      return {
        rows,
        total: rows.length,
        summary: {
          entries: rows.length,
          hidden: rows.filter((row) => row.hidden === true || row.hiddenByAncestor === true).length,
        },
      };
    };

    const accepted = (
      invalidation: "none" | "view",
      rowPatch?: Record<string, unknown>,
      summaryPatch?: Record<string, number>,
    ): PhiTableProviderMutationResult => ({
      status: "accepted",
      invalidation,
      ...(rowPatch ? { rowPatch } : {}),
      ...(summaryPatch ? { summaryPatch } : {}),
    });

    const mutate = async (request: PhiTableProviderMutationRequest): Promise<PhiTableProviderMutationResult> => {
      if (request.resourceKey !== "navigationItems") throw new Error("Unknown Navigation Table resource.");
      if (request.kind === "action" && request.actionKey === "create-navigation") {
        const localKey = typeof request.actionValue === "string"
          ? normalizePhiBuilderNavigationLocalKey(request.actionValue)
          : null;
        if (!localKey) {
          return { status: "rejected", invalidation: "none", errorCode: "invalid-navigation-key", message: "Navigation key is invalid." };
        }
        const state = getPhiDeveloperBuilderStateSnapshot();
        const cmsArea = resolvePhiBuilderAreaAsCmsArea(state.area);
        const navKey = formatPhiBuilderNavigationScopeKey(cmsArea, localKey);
        const surfaces = state.navigationSurfacesByArea[state.area] ?? [];
        if (surfaces.some((surface) => surface.navKey === navKey)) {
          return { status: "rejected", invalidation: "none", errorCode: "navigation-exists", message: "Navigation already exists." };
        }
        const surface = createPhiBuilderCustomNavigationSurface(navKey, localKey);
        addPhiWorkspaceNavigationSurface(state.area, surface);
        const navigation = (await loadPhiBuilderNavigationScope(navKey, surface)).navigation;
        const saved = await savePhiBuilderNavigationDraft(navigation);
        setPhiBuilderNavigationDraft(navKey, {
          ...navigation,
          draftAllocation: { revisionId: saved.revisionId, nextNodeSequence: saved.nextNodeSequence },
          baseRevisionId: saved.revisionId,
        });
        return { status: "accepted", invalidation: "none", canonicalValue: navKey };
      }
      const scope = await readNavigation(request.params);
      if (request.kind === "field") {
        const id = String(request.rowIdentity);
        const item = findNavigationItem(scope.navigation.items, id);
        if (!item) return { status: "rejected", invalidation: "none", errorCode: "not-found", message: "Navigation item not found." };
        const patch: Partial<PhiBuilderNavigationItem> = {};
        if (request.fieldKey === "label" && typeof request.proposedValue === "string") {
          patch.label = request.proposedValue;
        } else if (request.fieldKey === "href" && typeof request.proposedValue === "string" &&
          item.kind === "link" && item.source === "custom" && item.external === true) {
          if (!isPhiExternalHref(request.proposedValue)) {
            return { status: "rejected", invalidation: "none", errorCode: "invalid-external-href", message: "External navigation links require an external URL." };
          }
          patch.href = request.proposedValue;
          patch.external = true;
        } else if (request.fieldKey === "href" && typeof request.proposedValue === "string" && item.kind === "container") {
          const paths = createPhiBuilderNavigationPathContext(scope.state);
          const address = resolvePhiBuilderNavigationFolderAddress(item, paths.resolveLinkPath);
          // 404 leads nowhere; anything else must be what one of the container's direct children stands for.
          const choice = request.proposedValue === PHI_NAVIGATION_NOT_FOUND_CHOICE
            ? null
            : listPhiBuilderNavigationFolderChoices(item, paths.resolveLinkPath)
              .find((candidate) => candidate.value === request.proposedValue);
          if (choice === undefined) {
            return { status: "rejected", invalidation: "none", errorCode: "folder-choice-invalid", message: "A container can lead only to one of its direct children." };
          }
          const target = choice?.target ?? null;
          const withTarget = updateNavigationItem(scope.navigation.items, id, (current) => ({
            ...current,
            folder: address == null && target == null ? null : { address, target },
          }));
          // One folder, one target: every container of this Navigation standing for the folder takes it too.
          writeNavigation(scope, address ? applyPhiBuilderNavigationFolderTargets(withTarget, [{ address, target }]) : withTarget);
          return accepted("view", { href: request.proposedValue });
        } else if (request.fieldKey === "href" && typeof request.proposedValue === "string" &&
          item.kind === "link" && item.source === "custom" && item.external !== true && item.targetReference) {
          const target = createPhiBuilderNavigationPathContext(scope.state).pagePaths.get(request.proposedValue);
          if (!target || target.deleted) {
            return { status: "rejected", invalidation: "none", errorCode: "page-target-invalid", message: "A page link can point only to a Page of this Area." };
          }
          patch.targetReference = request.proposedValue as PhiPageReference;
          patch.targetDeleted = false;
          patch.href = target.path;
        } else if (request.fieldKey === "icon" &&
          (typeof request.proposedValue === "string" || request.proposedValue === null)) {
          patch.icon = request.proposedValue || null;
        }
        else if (request.fieldKey === "newTab" && typeof request.proposedValue === "boolean" &&
          item.kind === "link" && item.source === "custom") patch.newTab = request.proposedValue;
        else return { status: "rejected", invalidation: "none", errorCode: "field-readonly", message: "Navigation field cannot be changed." };
        writeNavigation(scope, updateNavigationItem(scope.navigation.items, id, (current) => ({ ...current, ...patch })));
        // The row holds the choice in `href`, whichever item fields the choice changed.
        return accepted("none", request.fieldKey === "href"
          ? { href: request.proposedValue }
          : patch as Record<string, unknown>);
      }
      if (request.kind === "row-move") {
        const movedId = String(request.movedRowIdentity);
        const parentId = request.targetParentRowIdentity == null ? null : String(request.targetParentRowIdentity);
        const moved = findNavigationItem(scope.navigation.items, movedId);
        if (!moved || (parentId && findNavigationItem(moved.children, parentId))) {
          return { status: "rejected", invalidation: "none", errorCode: "invalid-move", message: "Navigation item cannot be moved there." };
        }
        const extracted = extractNavigationItem(scope.navigation.items, movedId);
        if (!extracted.item) return { status: "rejected", invalidation: "none", errorCode: "not-found" };
        const items = insertNavigationItem(
          extracted.items,
          parentId,
          request.beforeRowIdentity == null ? null : String(request.beforeRowIdentity),
          request.afterRowIdentity == null ? null : String(request.afterRowIdentity),
          extracted.item,
        );
        writeNavigation(scope, items);
        return accepted("view");
      }
      if (request.kind === "drop") {
        if (request.payloadType !== PHI_BUILDER_NAVIGATION_DND_TYPE_PAGE) {
          return { status: "rejected", invalidation: "none", errorCode: "drop-type" };
        }
        const folderSource = parsePhiBuilderNavigationFolderDragSourceKey(request.sourceObjectIdentity);
        if (folderSource) {
          const pages = resolvePhiBuilderActivePageCatalog(
            folderSource.area,
            scope.state.modulePresetPagesByArea,
            scope.state.customPages,
            scope.state.persistedPageCatalogByArea,
          );
          const folder = findPhiBuilderCatalogNode(pages, folderSource.folderKey);
          if (!folder) return { status: "rejected", invalidation: "none", errorCode: "folder-not-found" };
          // Every id is allocated before the one write, so the whole folder is a single Undo step.
          let current = scope;
          const container = await buildPhiBuilderNavigationContainerFromCatalogFolder(folder, {
            allocateId: async () => {
              const allocated = await allocateItem(current);
              current = allocated.scope;
              return allocated.id;
            },
            createPageItem: (id, page) => page.reference
              ? createPageNavigationItem(
                id,
                folderSource.area,
                current.state.area,
                createPhiPageUri(page.reference),
                pages,
              )
              : null,
            createContainerItem: (id, label, children) => ({ ...createNavigationItem(id, "container"), label, children }),
          });
          if (!container) return { status: "rejected", invalidation: "none", errorCode: "folder-not-found" };
          writeNavigation(current, insertNavigationItem(
            current.navigation.items,
            request.targetParentRowIdentity == null ? null : String(request.targetParentRowIdentity),
            request.beforeRowIdentity == null ? null : String(request.beforeRowIdentity),
            request.afterRowIdentity == null ? null : String(request.afterRowIdentity),
            container,
          ));
          return accepted("view");
        }
        const source = parsePhiBuilderNavigationPageDragSourceKey(request.sourceObjectIdentity);
        if (!source) return { status: "rejected", invalidation: "none", errorCode: "drop-source" };
        const allocated = await allocateItem(scope);
        const pages = resolvePhiBuilderActivePageCatalog(
          source.area,
          allocated.scope.state.modulePresetPagesByArea,
          allocated.scope.state.customPages,
          allocated.scope.state.persistedPageCatalogByArea,
        );
        const item = createPageNavigationItem(
          allocated.id,
          source.area,
          allocated.scope.state.area,
          source.reference,
          pages,
        );
        if (!item) return { status: "rejected", invalidation: "none", errorCode: "page-not-found" };
        writeNavigation(allocated.scope, insertNavigationItem(
          allocated.scope.navigation.items,
          request.targetParentRowIdentity == null ? null : String(request.targetParentRowIdentity),
          request.beforeRowIdentity == null ? null : String(request.beforeRowIdentity),
          request.afterRowIdentity == null ? null : String(request.afterRowIdentity),
          item,
        ));
        return accepted("view");
      }
      if (request.kind === "action") {
        if ((request.actionKey === "hide" || request.actionKey === "show" || request.actionKey === "delete") &&
          request.rowIdentity != null) {
          const id = String(request.rowIdentity);
          const item = findNavigationItem(scope.navigation.items, id);
          if (!item) return { status: "rejected", invalidation: "none", errorCode: "not-found" };
          if ((request.actionKey === "hide" || request.actionKey === "show") && item.source === "module") {
            const hidden = request.actionKey === "hide";
            const items = updateNavigationItem(scope.navigation.items, id, (current) => ({ ...current, hidden }));
            writeNavigation(scope, items);
            const moduleTitles = new Map(scope.state.runtimeModuleDefinitions.map((module) => [module.moduleId, module.title]));
            const rows = flattenNavigationRows(items, moduleTitles, createPhiBuilderNavigationPathContext(scope.state));
            return accepted("none", { hidden }, {
              hidden: rows.filter((row) => row.hidden === true || row.hiddenByAncestor === true).length,
            });
          }
          if (request.actionKey !== "delete" || item.source !== "custom") {
            return { status: "rejected", invalidation: "none", errorCode: "action-not-allowed" };
          }
          writeNavigation(scope, removeNavigationItemForAction(scope.navigation.items, id));
          return accepted("view");
        }
        const kind = request.actionKey === "add-link" ? "link"
          : request.actionKey === "add-container" ? "container"
            : request.actionKey === "add-separator" ? "separator" : null;
        if (!kind) return { status: "rejected", invalidation: "none", errorCode: "unknown-action" };
        const allocated = await allocateItem(scope);
        const selectedId = request.selectedRowIdentities?.[0] == null ? null : String(request.selectedRowIdentities[0]);
        const selected = selectedId ? findNavigationItem(allocated.scope.navigation.items, selectedId) : null;
        const parentId = selected?.kind === "container" ? selected.id : null;
        const afterId = selected && selected.kind !== "container" ? selected.id : null;
        writeNavigation(allocated.scope, insertNavigationItem(
          allocated.scope.navigation.items, parentId, null, afterId, createNavigationItem(allocated.id, kind),
        ));
        return accepted("view");
      }
      return { status: "rejected", invalidation: "none", errorCode: "unsupported-mutation" };
    };

    const descriptor = PHI_BUILDER_RUNTIME_DATA_PROVIDER_DESCRIPTORS.find((candidate) =>
      candidate.key === PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.navigationTable);
    return {
      key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.navigationTable,
      resources: descriptor?.kind === "table" ? descriptor.resources.map((resource) => ({
        ...resource,
        bindingFields: "bindingFields" in resource ? resource.bindingFields?.map((field) => field.key === "navKey"
          ? {
              ...field,
              defaultValue: resolvePhiBuilderNavigationWidgetNavKey(undefined, navigationSearchValue, area),
            }
          : field) : undefined,
      })) : [],
      query,
      mutate,
    };
    // The catalog slices are the identity of the rows; the functions read the snapshot, so the rule
    // cannot see that they matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNavigationDraft, activeNavigationKey, area, customPages, modulePresetPagesByArea, navigationSearchValue, navigationSurfacesByArea, persistedPageCatalogByArea]);

  return <PhiTableProviderClient registration={registration}>{children}</PhiTableProviderClient>;
}
