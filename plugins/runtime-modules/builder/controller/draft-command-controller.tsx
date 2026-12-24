"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PhiAccessViewer } from "../../../../types/access";
import { PHI_BUILDER_AREA_KEYS } from "../../../../constants/cms-areas";

import { usePhiConfirmDialog } from "../../../../components/controls/phi-confirm-dialog";
import {
  formatPhiHistoryMoveMessage,
  type PhiHistoryLabels,
} from "../../../../components/widgets/label-types/history";
import { usePhiApplicationFeedback } from "../../../../components/runtime/use-phi-application-feedback";
import type { PhiBuilderSavedHistoryHead, PhiBuilderStandingSubmission } from "./draft-status-controller";
import { usePhiBuilderTextsByOthersDialog } from "./texts-by-others-dialog";
import { formatPhiPublishedMessage, type PhiReleaseLabels } from "../../../../components/widgets/label-types/release";
import { createPhiDefaultAreaRuntimeModuleIds } from "../../area-module-defaults";
import { getPhiBuilderPageDraftKey } from "../region-keys";
import {
  findPhiPageNodePath,
  resolvePhiBuilderActivePageCatalog,
  resolvePhiBuilderActivePageKey,
  resolvePhiBuilderPagePresetSource,
} from "../../../../helpers/cms-page-catalog";
import { deleteCmsDraft } from "../../../../helpers/cms-draft-delete";
import {
  normalizePhiBuilderPageSearchParam,
  PHI_BUILDER_PAGE_SEARCH_PARAM,
} from "../../../../helpers/cms-scope-search-params";
import { findPageKeyByReference } from "../offered-page-catalog";
import { loadPhiBuilderPersistedPageCatalog } from "../page-catalog-client";
import { PHI_BUILDER_PREVIEW_SEARCH_PARAM } from "../preview-transport";
import { buildPhiBuilderLiveHref,
  clearPhiDeveloperBuilderDraftAllocation,
  createPhiDeveloperBuilderInitialPageDrafts,
  getPhiDeveloperBuilderModulesServerDrafts,
  savePhiDeveloperBuilderModulesDraft,
  publishPhiDeveloperBuilderModulesDraft,
  publishPhiDeveloperBuilderModulesServerDraft,
  previewPhiDeveloperBuilderDraft,
  resolvePhiBuilderPageDraftAddress,
  publishPhiDeveloperBuilderDraft,
  submitPhiDeveloperBuilderDraft,
  submitPhiDeveloperBuilderModulesDraft,
  submitPhiDeveloperBuilderModulesServerDraft,
  withdrawPhiBuilderSubmission,
  savePhiDeveloperBuilderDraft,
  PhiBuilderAreaStructureTakenError,
} from "../persistence";
import {
  clearPhiBuilderNavigationDraft,
  getPhiBuilderNavigationDraftSnapshot,
  updatePhiBuilderNavigationDraft,
  restorePhiBuilderNavigationDraft,
  setPhiBuilderNavigationDraft,
} from "../navigation-store";
import {
  deletePhiBuilderNavigationDraft,
  loadPhiBuilderNavigationDraft,
  loadPhiBuilderNavigationScope,
  publishPhiBuilderNavigationDraft,
  submitPhiBuilderNavigationDraft,
  savePhiBuilderNavigationDraft,
  type PhiBuilderNavigationFolderCarry,
} from "../navigation-persistence";
import {
  clearPhiBuilderModuleAreasDirty,
  invalidatePhiBuilderDraftContext,
  markPhiBuilderModuleAreasDirty,
  getPhiDeveloperRegionDraftsSnapshot,
  markPhiBuilderPageDeleted,
  restorePhiBuilderPageMetaDrafts,
  mergePhiDeveloperRegionDrafts,
  restorePhiDeveloperBuilderAreaMeta,
  restorePhiDeveloperRegionDrafts,
  setPhiDeveloperBuilderAreaRootRoute,
} from "../developer-workspace-store";
import type {
  PhiDeveloperBuilderArea,
  PhiDeveloperBuilderCommandWorkspace,
  PhiDeveloperBuilderWorkspaceState,
} from "../developer-workspace-types";
import { findPhiBuilderNavigationSurface } from "../../../../helpers/cms-navigation-catalog";
import {
  createPhiBuilderHistoryContext,
  phiBuilderHistory,
  type PhiBuilderHistorySnapshot,
} from "../history";
import { usePhiBuilderModuleMetas } from "../plugin-meta-store";
import {
  addPhiWorkspaceCustomPage,
  removePhiWorkspaceCustomPage,
  setPhiWorkspaceModuleSelection,
  storePhiWorkspacePersistedPages,
} from "../workspace-catalog-actions";
import type { PhiBuilderNavigationItem } from "../../../../helpers/cms-navigation-catalog";
import {
  applyPhiBuilderNavigationFolderTargets,
  refreshPhiBuilderNavigationFolderAddresses,
} from "../navigation-folder-address";
import { usePhiBuilderPageTree } from "./page-controller-helpers";
import { createPhiBuilderNavigationPathContext } from "../navigation-path-context";

export type PhiDeveloperBuilderToolbarCommand =
  | "save"
  | "preview"
  | "publish"
  | "submit"
  | "withdraw"
  | "undo"
  | "redo"
  | "reset";

export function usePhiBuilderDraftCommandController({
  effectiveArea,
  effectiveNavKey,
  effectivePageKey,
  pathname,
  captureHistoryHead,
  reportSaved,
  reread,
  submissions,
  releaseLabels,
  hasUnsavedChanges,
  state,
  viewer,
  historyLabels,
}: {
  effectiveArea: PhiDeveloperBuilderArea;
  effectiveNavKey: string;
  effectivePageKey: string;
  pathname: string | null;
  /** The undo-history head as a save or publish begins, read before the drafts are snapshotted. */
  captureHistoryHead: () => PhiBuilderSavedHistoryHead;
  /** Tells the draft status what a save or publish of the workspace on screen stored, and at which head. */
  reportSaved: (
    status: "draft" | "published",
    revisionId: number | null,
    savedAt: PhiBuilderSavedHistoryHead,
  ) => void;
  /** Reads the draft status again after a submit (with the head it was taken at) or a withdrawal. */
  reread: (savedAt?: PhiBuilderSavedHistoryHead) => void;
  /** What stands submitted on the workspace on screen. */
  submissions: readonly PhiBuilderStandingSubmission[];
  releaseLabels: PhiReleaseLabels;
  /** Whether the workspace on screen holds edits no stored revision has. */
  hasUnsavedChanges: boolean;
  state: PhiDeveloperBuilderWorkspaceState;
  viewer: PhiAccessViewer;
  /** What an undo or redo says it moved, in the author's language. */
  historyLabels: PhiHistoryLabels;
}) {
  /*
   * Every one of these is a command from a toolbar somewhere else, so there is nothing on screen to
   * hang a Popconfirm on. Drawn as a Dialog by this Controller rather than asked of Ant Design's
   * `App`, whose provider would otherwise sit in every page's first load for the sake of questions
   * only the Builder asks.
   */
  const { confirm, confirmDialog } = usePhiConfirmDialog();
  const { ask: askTextsByOthers, textsDialog } = usePhiBuilderTextsByOthersDialog(releaseLabels);
  const router = useRouter();
  const { showMessage } = usePhiApplicationFeedback();
  const builderModuleMetas = usePhiBuilderModuleMetas(effectiveArea);
  /*
   * The draft action in progress. A ref, not state: two commands arriving in one tick both read the
   * state from before either set it, and both ran -- the second one into a 409.
   */
  const activeDraftActionRef = useRef<PhiDeveloperBuilderToolbarCommand | null>(null);
  const setActiveDraftAction = (next: PhiDeveloperBuilderToolbarCommand | null) => {
    activeDraftActionRef.current = next;
  };
  /*
   * A discarded draft is dropped here only once the server's new answer has arrived: the canvas fills
   * whatever it misses from the props it holds, and until then those still carry the discarded draft.
   */
  const [isRereading, startReread] = useTransition();
  const pendingDiscardRef = useRef<Parameters<typeof invalidatePhiBuilderDraftContext>[0] | null>(null);
  useEffect(() => {
    const discarded = pendingDiscardRef.current;
    if (isRereading || !discarded) {
      return;
    }
    pendingDiscardRef.current = null;
    invalidatePhiBuilderDraftContext(discarded);
    activeDraftActionRef.current = null;
  }, [isRereading]);
  /*
   * A published rename whose new address is not yet the Page address on screen. The old key stays listed
   * until then, so nothing on screen asks for a Page the catalog no longer has.
   */
  const movedPageRef = useRef<{ area: PhiDeveloperBuilderArea; pageKey: string } | null>(null);
  useEffect(() => {
    const moved = movedPageRef.current;
    if (!moved || (moved.area === effectiveArea && moved.pageKey === effectivePageKey)) {
      return;
    }
    movedPageRef.current = null;
    removePhiWorkspaceCustomPage(moved.area, moved.pageKey);
    invalidatePhiBuilderDraftContext({ workspace: "pages", area: moved.area, pageKey: moved.pageKey });
  }, [effectiveArea, effectivePageKey]);
  const currentPageTree = usePhiBuilderPageTree(effectiveArea, state);
  const navigationSurface = findPhiBuilderNavigationSurface(
    state.navigationSurfacesByArea[effectiveArea] ?? [],
    effectiveNavKey,
  );

  async function resolveCurrentNavigationDraft() {
    if (!navigationSurface) {
      throw new Error(`Navigation surface "${effectiveNavKey}" is not loaded.`);
    }
    const currentDraft = getPhiBuilderNavigationDraftSnapshot(effectiveNavKey);
    if (currentDraft) {
      return withCurrentFolderAddresses(currentDraft);
    }

    const scope = await loadPhiBuilderNavigationScope(effectiveNavKey, navigationSurface);
    setPhiBuilderNavigationDraft(effectiveNavKey, scope.navigation);
    phiBuilderHistory.clear(createPhiBuilderHistoryContext({
      workspace: "navigation",
      area: effectiveArea,
      navKey: effectiveNavKey,
    }));
    return withCurrentFolderAddresses(scope.navigation);
  }

  /*
   * A save may have carried folder targets into other Navigations of the Area (phis-server REFERENCES.md, "Folder
   * addresses"). Their Drafts on the server moved; one open here takes the same targets and the new base
   * revision, one that is not is loaded, and neither records history -- Undo stays per Navigation. One open
   * from an older revision than the carry built on stays as it is, so Core refuses its next save.
   */
  async function adoptCarriedFolderTargets(carriedOver: readonly PhiBuilderNavigationFolderCarry[]) {
    if (carriedOver.length === 0) return;
    const surfaces = state.navigationSurfacesByArea[effectiveArea] ?? [];
    for (const carry of carriedOver) {
      const open = getPhiBuilderNavigationDraftSnapshot(carry.key);
      if (open) {
        if (open.baseRevisionId !== carry.baseRevisionId) continue;
        updatePhiBuilderNavigationDraft(carry.key, (current) => ({
          ...current!,
          items: applyPhiBuilderNavigationFolderTargets(current!.items, carry.folders),
          draftAllocation: {
            revisionId: carry.revisionId,
            nextNodeSequence: Math.max(current!.draftAllocation?.nextNodeSequence ?? 1, carry.nextNodeSequence),
          },
          baseRevisionId: carry.revisionId,
        }));
        continue;
      }
      const surface = surfaces.find((candidate) => candidate.navKey === carry.key);
      if (surface) {
        setPhiBuilderNavigationDraft(carry.key, (await loadPhiBuilderNavigationScope(carry.key, surface)).navigation);
      }
    }
    showMessage({
      level: "info",
      content: `The folder target was also set in ${carriedOver.map((carry) => carry.key).join(", ")}.`,
    });
  }

  /*
   * A folder address is resolved when the Draft is saved or published (phis-server REFERENCES.md, "Folder addresses"): a
   * Page moved in /pages since the last Navigation edit has moved the folder its container stands for.
   */
  function withCurrentFolderAddresses<TNavigation extends { items: PhiBuilderNavigationItem[] }>(navigation: TNavigation) {
    const items = refreshPhiBuilderNavigationFolderAddresses(
      navigation.items,
      createPhiBuilderNavigationPathContext(state).resolveLinkPath,
    );
    return items === navigation.items ? navigation : { ...navigation, items };
  }



  /* The catalog is read once per Area; what a publish or a discard changed in it is read again. */
  async function rereadPageCatalog(area: PhiDeveloperBuilderArea) {
    try {
      return await loadPhiBuilderPersistedPageCatalog(area, { refresh: true });
    } catch (error) {
      showMessage({ level: "error", content: error instanceof Error ? error.message : "Failed to load page catalog." });
      return null;
    }
  }

  /** A Site Page's key is its path, so publishing a rename moves the Builder to the new one. */
  async function adoptPublishedPageCatalog() {
    const published = findPhiPageNodePath(currentPageTree, effectivePageKey)?.at(-1);
    const persisted = await rereadPageCatalog(effectiveArea);
    if (!persisted) {
      return;
    }
    const nextPageKey = published?.reference
      ? findPageKeyByReference(
          resolvePhiBuilderActivePageCatalog(effectiveArea, state.modulePresetPagesByArea, state.customPages, {
            [effectiveArea]: persisted,
          }),
          published.reference,
        )
      : null;
    if (!published || !nextPageKey || nextPageKey === effectivePageKey) {
      storePhiWorkspacePersistedPages(effectiveArea, persisted);
      return;
    }

    const search = new URLSearchParams(window.location.search);
    const addressed = normalizePhiBuilderPageSearchParam(search.get(PHI_BUILDER_PAGE_SEARCH_PARAM));
    if (typeof pathname !== "string" || (addressed ?? effectivePageKey) !== effectivePageKey) {
      removePhiWorkspaceCustomPage(effectiveArea, effectivePageKey);
      storePhiWorkspacePersistedPages(effectiveArea, persisted);
      return;
    }
    if (!state.customPages[effectiveArea]?.some((page) => page.key === effectivePageKey)) {
      addPhiWorkspaceCustomPage(effectiveArea, {
        key: effectivePageKey,
        title: published.title,
        storagePath: published.storagePath,
      });
    }
    movedPageRef.current = { area: effectiveArea, pageKey: effectivePageKey };
    invalidatePhiBuilderDraftContext({ workspace: "pages", area: effectiveArea, pageKey: nextPageKey });
    storePhiWorkspacePersistedPages(effectiveArea, persisted);
    search.set(PHI_BUILDER_PAGE_SEARCH_PARAM, nextPageKey);
    search.delete(PHI_BUILDER_PREVIEW_SEARCH_PARAM);
    router.replace(`${pathname}?${search.toString()}`, { scroll: false });
  }

  /**
   * The Areas whose selection was edited here. The Modules workspace edits the whole activation matrix
   * at once, so its commands walk this list instead of the header Area scope.
   */
  function resolveModulesCommandAreas(): PhiDeveloperBuilderArea[] {
    return [...(state.modulesDirtyAreas ?? [])];
  }

  /**
   * The open Module drafts of the Areas not edited here. Publishing the selection publishes those too:
   * a draft saved earlier, from another Area's page or in another session, is part of the selection
   * (owner, 2026-12-14). They are published as the server holds them -- saving them from this client
   * would put the selection it loaded over the one saved since. Every Area the Builder edits is asked,
   * in one read, and a failed read is the command's failure: taking it for "no draft" told the author
   * there was nothing to publish while a draft stood.
   */
  function resolveModulesServerDrafts(edited: readonly PhiDeveloperBuilderArea[]) {
    return getPhiDeveloperBuilderModulesServerDrafts(
      (PHI_BUILDER_AREA_KEYS as readonly PhiDeveloperBuilderArea[]).filter((area) => !edited.includes(area)),
    );
  }

  async function runSaveCommand(
    workspaceKind: Exclude<PhiDeveloperBuilderCommandWorkspace, "theme" | null>,
  ) {
    if (workspaceKind === "modules") {
      const areas = resolveModulesCommandAreas();
      if (areas.length === 0) {
        showMessage({ level: "info", content: "No module selection changes to save." });
        return;
      }
      const savedAt = captureHistoryHead();
      let lastRevisionId: number | null = null;
      for (const area of areas) {
        const modulesResult = await savePhiDeveloperBuilderModulesDraft(state, { scope: { area } });
        lastRevisionId = modulesResult.revisionId;
      }
      reportSaved("draft", lastRevisionId, savedAt);
      showMessage({
        level: "success",
        content: areas.length === 1
          ? "Saved module selection draft."
          : `Saved module selection drafts for ${areas.length} areas.`,
      });
      return;
    }

    const savedAt = captureHistoryHead();
    const result = workspaceKind === "navigation"
      ? await Promise.resolve().then(async () => {
          const navigationDraft = await resolveCurrentNavigationDraft();
          return savePhiBuilderNavigationDraft(navigationDraft);
        })
      : await savePhiDeveloperBuilderDraft(
          state,
          getPhiDeveloperRegionDraftsSnapshot(),
          workspaceKind,
          {
            builderPlugins: builderModuleMetas.plugins,
            pathname,
            scope: {
              area: effectiveArea,
              pageKey: effectivePageKey,
            },
          },
        );

    reportSaved("draft", result.revisionId, savedAt);
    if (!("savedScopes" in result)) {
      const navigationDraft = await resolveCurrentNavigationDraft();
      setPhiBuilderNavigationDraft(effectiveNavKey, {
        ...navigationDraft,
        draftAllocation: {
          revisionId: result.revisionId,
          nextNodeSequence: result.nextNodeSequence,
        },
        baseRevisionId: result.revisionId,
      });
      showMessage({ level: "success", content: "Saved navigation draft." });
      await adoptCarriedFolderTargets(result.carriedOver);
      return;
    }

    showMessage({ level: "success", content: result.savedScopes === 1 ? "Saved CMS draft." : `Saved ${result.savedScopes} CMS drafts.` });
  }

  async function runPublishCommand(
    workspaceKind: Exclude<PhiDeveloperBuilderCommandWorkspace, "theme" | null>,
  ) {
    if (workspaceKind === "modules") {
      const edited = resolveModulesCommandAreas();
      const serverDrafts = await resolveModulesServerDrafts(edited);
      const count = edited.length + serverDrafts.length;
      if (count === 0) {
        showMessage({ level: "info", content: "No module selection changes to publish." });
        return;
      }
      const savedAt = captureHistoryHead();
      for (const area of edited) {
        await publishPhiDeveloperBuilderModulesDraft(state, { scope: { area } });
      }
      for (const draft of serverDrafts) {
        await publishPhiDeveloperBuilderModulesServerDraft(draft.area, draft.revisionId);
      }
      clearPhiBuilderModuleAreasDirty();
      reportSaved("published", null, savedAt);
      showMessage({
        level: "success",
        content: count === 1
          ? "Published module selection."
          : `Published module selection for ${count} areas.`,
      });
      if (serverDrafts.length > 0) {
        // What was published from the server is not what this client holds for those Areas.
        router.refresh();
      }
      return;
    }

    const savedAt = captureHistoryHead();
    if (workspaceKind === "navigation") {
      const navigationDraft = await resolveCurrentNavigationDraft();
      const saved = await savePhiBuilderNavigationDraft(navigationDraft);
      // Adopted before the publish: a refused publish leaves this save as what the next one builds on.
      setPhiBuilderNavigationDraft(effectiveNavKey, {
        ...(await resolveCurrentNavigationDraft()),
        draftAllocation: { revisionId: saved.revisionId, nextNodeSequence: saved.nextNodeSequence },
        baseRevisionId: saved.revisionId,
      });
      // The save carried them already, whether or not the publish goes through.
      await adoptCarriedFolderTargets(saved.carriedOver);
      await publishPhiBuilderNavigationDraft(effectiveNavKey, saved.revisionId);
      reportSaved("published", null, savedAt);
      showMessage({ level: "success", content: "Published CMS draft." });
      return;
    }

    const result = await publishPhiDeveloperBuilderDraft(
      state,
      getPhiDeveloperRegionDraftsSnapshot(),
      workspaceKind,
      {
        builderPlugins: builderModuleMetas.plugins,
        pathname,
        askTextsByOthers,
        scope: {
          area: effectiveArea,
          pageKey: effectivePageKey,
        },
      },
    );
    if (!result.published) {
      // The save stands, and a submission of an earlier revision with it.
      reportSaved("draft", result.revisionId, savedAt);
      showMessage({ level: "info", content: releaseLabels.nothingPublished });
      return;
    }

    reportSaved("published", null, savedAt);
    showMessage({
      level: "success",
      content: formatPhiPublishedMessage(
        releaseLabels,
        workspaceKind === "structure" ? "shell" : "page",
        result.published.contents,
        result.published.withdrawn,
      ),
    });
    if (workspaceKind === "pages") {
      await adoptPublishedPageCatalog();
    }
  }

  /** Saves what is on screen and puts it forward for release, for somebody who may not publish. */
  async function runSubmitCommand(
    workspaceKind: Exclude<PhiDeveloperBuilderCommandWorkspace, "theme" | null>,
  ) {
    const savedAt = captureHistoryHead();
    if (workspaceKind === "modules") {
      const edited = resolveModulesCommandAreas();
      const serverDrafts = await resolveModulesServerDrafts(edited);
      if (edited.length + serverDrafts.length === 0) {
        showMessage({ level: "info", content: releaseLabels.nothingToSubmit });
        return;
      }
      for (const area of edited) {
        await submitPhiDeveloperBuilderModulesDraft(state, { scope: { area } });
      }
      for (const draft of serverDrafts) {
        await submitPhiDeveloperBuilderModulesServerDraft(draft.area, draft.revisionId);
      }
    } else if (workspaceKind === "navigation") {
      const navigationDraft = await resolveCurrentNavigationDraft();
      const saved = await savePhiBuilderNavigationDraft(navigationDraft);
      setPhiBuilderNavigationDraft(effectiveNavKey, {
        ...(await resolveCurrentNavigationDraft()),
        draftAllocation: { revisionId: saved.revisionId, nextNodeSequence: saved.nextNodeSequence },
        baseRevisionId: saved.revisionId,
      });
      await adoptCarriedFolderTargets(saved.carriedOver);
      await submitPhiBuilderNavigationDraft(effectiveNavKey, saved.revisionId);
    } else {
      await submitPhiDeveloperBuilderDraft(
        state,
        getPhiDeveloperRegionDraftsSnapshot(),
        workspaceKind,
        {
          builderPlugins: builderModuleMetas.plugins,
          pathname,
          scope: {
            area: effectiveArea,
            pageKey: effectivePageKey,
          },
        },
      );
    }

    reread(savedAt);
    showMessage({ level: "success", content: releaseLabels.submitted });
  }

  async function runWithdrawCommand() {
    if (submissions.length === 0) {
      showMessage({ level: "info", content: releaseLabels.nothingSubmitted });
      return;
    }
    try {
      for (const submission of submissions) {
        await withdrawPhiBuilderSubmission(submission.withdrawUrl);
      }
      showMessage({ level: "success", content: releaseLabels.withdrawn });
    } finally {
      // Refused or not, what stands submitted is read again.
      reread();
    }
  }

  async function runPreviewCommand(
    workspaceKind: Exclude<PhiDeveloperBuilderCommandWorkspace, "theme" | null>,
  ) {
    if (workspaceKind === "navigation") {
      if (!navigationSurface) {
        throw new Error(`Navigation surface "${effectiveNavKey}" is not loaded.`);
      }
      const draft = await loadPhiBuilderNavigationDraft(effectiveNavKey, navigationSurface);
      if (!draft) {
        throw new Error("No saved navigation draft found for the current navigation key.");
      }

      const previewPageKey =
        resolvePhiBuilderActivePageKey(null, resolvePhiBuilderActivePageCatalog(
          effectiveArea,
          state.modulePresetPagesByArea,
          state.customPages ?? {},
          state.persistedPageCatalogByArea,
        )) ?? effectivePageKey;
      const previewHref = new URL(
        buildPhiBuilderLiveHref(effectiveArea, previewPageKey, currentPageTree, "pages"),
        window.location.origin,
      );
      previewHref.searchParams.set("navRevision", String(draft.revisionId));
      window.open(`${previewHref.pathname}${previewHref.search}${previewHref.hash}`, "_blank", "noopener,noreferrer");
      return;
    }

    if (workspaceKind === "modules") {
      /*
       * Nothing on the Modules page names a page -- the selection is site-wide -- so Preview opens the
       * Area itself: its first catalog page, rather than whatever page another workspace last held.
       */
      const previewPageKey =
        resolvePhiBuilderActivePageKey(null, resolvePhiBuilderActivePageCatalog(
          effectiveArea,
          state.modulePresetPagesByArea,
          state.customPages ?? {},
          state.persistedPageCatalogByArea,
        )) ?? effectivePageKey;
      window.open(
        buildPhiBuilderLiveHref(effectiveArea, previewPageKey, currentPageTree, "structure"),
        "_blank",
        "noopener,noreferrer",
      );
      return;
    }

    const previewScope = {
      area: effectiveArea,
      pageKey: effectivePageKey,
    };
    /*
     * A preview is of the saved draft, or -- when nothing is saved -- of what is published, which is then
     * what the page is. A read that failed is the command's error rather than the live page: the author
     * would take what is published for a draft that may exist. What the preview leaves out is said
     * before it opens, and which of the two it shows.
     */
    const result = await previewPhiDeveloperBuilderDraft(state, workspaceKind, {
      viewer,
      pathname,
      scope: previewScope,
    });
    if (hasUnsavedChanges) {
      showMessage({
        level: "warning",
        content: result.revisionId == null
          ? "Nothing is saved yet, so the preview shows the published page. Save to include your changes."
          : "The preview shows the last saved draft. Save to include your latest changes.",
      });
    }
    window.open(result.previewHref, "_blank", "noopener,noreferrer");
  }

  /** Discarding a Draft withdraws what stands submitted on its scope, which the question says. */
  function withSubmissionNote(content: string) {
    return submissions.length > 0 ? `${content} ${releaseLabels.discardWithdraws}` : content;
  }

  /**
   * Throws away the open draft of the Area's shell or of a Page, and shows what is published again.
   *
   * A draft is the only thing this deletes: nothing live changes, and the revision history keeps what was
   * published. Going back to a Module's preset is a different act -- it deletes the Site's override and
   * changes what is live at once -- and it lives in Revisions, with the history it discards in view
   * (phis-server CONTENT.md, Reset). Putting the preset into the draft instead, as this command once did,
   * published a frozen copy of the preset that no later Module update would reach.
   *
   * The workspace is read again afterwards rather than patched: what stands now is the published state,
   * which only the server holds.
   */
  function confirmDiscardDraft(workspaceKind: "structure" | "pages") {
    confirm({
      title: "Discard the draft?",
      content: withSubmissionNote(
        "This deletes the open draft. The editor shows what is published again, and nothing live changes.",
      ),
      confirmLabel: "Discard draft",
      danger: true,
      cancelLabel: "Cancel",
      onConfirm: async () => {
        if (activeDraftActionRef.current != null) {
          return;
        }
        setActiveDraftAction("reset");
        try {
          if (workspaceKind === "structure") {
            const source = state.areaPresetSourcesByArea[effectiveArea] ?? null;
            await deleteCmsDraft("/api/site/cms/area", {
              area: effectiveArea,
              ownerModuleId: source?.ownerModuleId,
              presetKey: source?.presetKey,
            });
          } else {
            const pages = resolvePhiBuilderActivePageCatalog(
              effectiveArea,
              state.modulePresetPagesByArea,
              state.customPages,
              state.persistedPageCatalogByArea,
            );
            await deleteCmsDraft("/api/site/cms/page", {
              area: effectiveArea,
              ...resolvePhiBuilderPageDraftAddress(effectiveArea, effectivePageKey, pages),
            });
          }
          if (workspaceKind === "pages") {
            const persisted = await rereadPageCatalog(effectiveArea);
            if (persisted) {
              storePhiWorkspacePersistedPages(effectiveArea, persisted);
            }
          }
          reportSaved("published", null, captureHistoryHead());
          showMessage({ level: "success", content: "Discarded the draft." });
          pendingDiscardRef.current = workspaceKind === "pages"
            ? { workspace: "pages", area: effectiveArea, pageKey: effectivePageKey }
            : { workspace: "structure", area: effectiveArea };
          startReread(() => {
            // A preview snapshot holds the discarded draft and would be merged back.
            const search = new URLSearchParams(window.location.search);
            if (typeof pathname === "string" && search.has(PHI_BUILDER_PREVIEW_SEARCH_PARAM)) {
              search.delete(PHI_BUILDER_PREVIEW_SEARCH_PARAM);
              router.replace(`${pathname}?${search.toString()}`, { scroll: false });
            }
            router.refresh();
          });
        } catch (error) {
          showMessage({ level: "error", content: error instanceof Error ? error.message : "Discarding the draft failed." });
          throw error;
        } finally {
          // A discard under way keeps the commands off until the draft is gone here as well.
          if (!pendingDiscardRef.current) {
            setActiveDraftAction(null);
          }
        }
      },
    });
  }

  /**
   * Deletes a Page the Site made, as a draft the next publish carries out.
   *
   * A Module's Page cannot be deleted -- its address is the Module's -- and taking it back to its preset is
   * Revisions' act, not this one.
   */
  function confirmResetPage() {
    const pages = resolvePhiBuilderActivePageCatalog(
      effectiveArea,
      state.modulePresetPagesByArea,
      state.customPages,
      state.persistedPageCatalogByArea,
    );
    if (resolvePhiBuilderPagePresetSource(effectivePageKey, pages)) {
      showMessage({
        level: "info",
        content: "A Module's page cannot be deleted. Its revisions can take it back to the Module's preset.",
      });
      return;
    }

    confirm({
      title: "Delete page?",
      content: "This prepares a delete draft. The live page returns 404 after the draft is published.",
      confirmLabel: "Create delete draft",
      danger: true,
      cancelLabel: "Cancel",
      onConfirm: async () => {
        if (activeDraftActionRef.current != null || movedPageRef.current) {
          return;
        }
        setActiveDraftAction("reset");
        try {
          const nextDrafts = createPhiDeveloperBuilderInitialPageDrafts({
            area: effectiveArea,
            pageKey: effectivePageKey,
            title: "",
          });
          const pageDeleteDraftKey = getPhiBuilderPageDraftKey(effectiveArea, "page_delete", effectivePageKey);
          mergePhiDeveloperRegionDrafts(nextDrafts);
          markPhiBuilderPageDeleted(pageDeleteDraftKey);
          const result = await savePhiDeveloperBuilderDraft(
            {
              ...state,
              deletedPageDrafts: {
                ...state.deletedPageDrafts,
                [pageDeleteDraftKey]: true,
              },
            },
            {
              ...getPhiDeveloperRegionDraftsSnapshot(),
              ...nextDrafts,
            },
            "pages",
            {
              builderPlugins: builderModuleMetas.plugins,
              pathname,
              scope: {
                area: effectiveArea,
                pageKey: effectivePageKey,
              },
            },
          );
          phiBuilderHistory.clear(createPhiBuilderHistoryContext({
            workspace: "pages",
            area: effectiveArea,
            pageKey: effectivePageKey,
          }));
          reportSaved("draft", result.revisionId, captureHistoryHead());
          showMessage({ level: "success", content: "Saved page delete draft." });
        } catch (error) {
          showMessage({ level: "error", content: error instanceof Error ? error.message : "Page delete failed." });
          throw error;
        } finally {
          setActiveDraftAction(null);
        }
      },
    });
  }

  function confirmResetNavigation() {
    confirm({
      title: "Delete navigation draft?",
      content: withSubmissionNote("This removes the current navigation draft and restores the published navigation tree."),
      confirmLabel: "Delete and reset",
      danger: true,
      cancelLabel: "Cancel",
      onConfirm: async () => {
        if (activeDraftActionRef.current != null) {
          return;
        }
        setActiveDraftAction("reset");
        try {
          await deletePhiBuilderNavigationDraft(effectiveNavKey);
          clearPhiBuilderNavigationDraft(effectiveNavKey);
          phiBuilderHistory.clear(createPhiBuilderHistoryContext({
            workspace: "navigation",
            area: effectiveArea,
            navKey: effectiveNavKey,
          }));
          reportSaved("published", null, captureHistoryHead());
          /*
           * Clearing the Draft is the reload: the Navigation table re-reads a scope with no Draft from
           * Core, which is the published tree now, and the canvas falls back to the surface. This sent a
           * `navigation/reload` to the Controller's own address once, which nothing ever answered -- and
           * a Controller does not hear its own echo (SIGNALS.md, "Addresses").
           */
          showMessage({ level: "success", content: "Reset navigation draft." });
        } catch (error) {
          showMessage({ level: "error", content: error instanceof Error ? error.message : "Navigation reset failed." });
          throw error;
        } finally {
          setActiveDraftAction(null);
        }
      },
    });
  }

  /**
   * A structure save Core refused because the Area stores its one structure under another shell -- the
   * base shell's, saved before a Module that brings its own was switched on. The stored structure is
   * cleared only when asked, and the Module selection stays; then the command runs again.
   */
  function confirmClearStoredStructure(
    error: PhiBuilderAreaStructureTakenError,
    command: "save" | "publish" | "submit",
    workspaceKind: Exclude<PhiDeveloperBuilderCommandWorkspace, "theme" | null>,
  ) {
    confirm({
      title: "Clear the stored structure?",
      content:
        `${error.message} Clearing removes the structure saved for that shell, with its drafts and ` +
        "revisions, and changes nothing live while that shell is not the one the Area takes. Then this " +
        "structure is saved.",
      confirmLabel: "Clear and save",
      danger: true,
      cancelLabel: "Cancel",
      onConfirm: async () => {
        if (activeDraftActionRef.current != null) {
          return;
        }
        setActiveDraftAction(command);
        try {
          await deleteCmsDraft("/api/site/cms/area/override", {
            area: error.area,
            ownerModuleId: error.storedSource.ownerModuleId,
            presetKey: error.storedSource.presetKey,
          });
          clearPhiDeveloperBuilderDraftAllocation({
            area: error.area,
            pageKey: effectivePageKey,
            workspaceKind: "structure",
          });
          await runDraftCommand(command, workspaceKind);
        } catch (retryError) {
          showMessage({
            level: "error",
            content: retryError instanceof Error ? retryError.message : "Clearing the stored structure failed.",
          });
          throw retryError;
        } finally {
          setActiveDraftAction(null);
        }
      },
    });
  }

  function runDraftCommand(
    command: "save" | "publish" | "submit",
    workspaceKind: Exclude<PhiDeveloperBuilderCommandWorkspace, "theme" | null>,
  ) {
    return command === "save"
      ? runSaveCommand(workspaceKind)
      : command === "publish"
        ? runPublishCommand(workspaceKind)
        : runSubmitCommand(workspaceKind);
  }

  function runResetCommand(
    workspaceKind: Exclude<PhiDeveloperBuilderCommandWorkspace, "theme" | null>,
  ) {
    if (workspaceKind === "structure" || workspaceKind === "pages") {
      confirmDiscardDraft(workspaceKind);
      return;
    }

    // A Module selection has no reset: its draft is published or changed, never set back (B4).
    if (workspaceKind === "modules") {
      return;
    }

    confirmResetNavigation();
  }

  function runBuilderCommand(command: PhiDeveloperBuilderToolbarCommand) {
    const workspaceKind = state.commandWorkspace;
    if (workspaceKind == null) {
      return;
    }

    if (workspaceKind === "theme") {
      return;
    }

    // Nor while the address still names the Page a publish has just moved: a save would recreate it.
    if (activeDraftActionRef.current != null || movedPageRef.current) {
      return;
    }

    if (command === "reset") {
      runResetCommand(workspaceKind);
      return;
    }

    const historyContext = createPhiBuilderHistoryContext({
      workspace: workspaceKind,
      area: effectiveArea,
      pageKey: effectivePageKey,
      navKey: effectiveNavKey,
    });
    const applyHistorySnapshot = (snapshot: PhiBuilderHistorySnapshot) => {
      if (snapshot.kind === "composite") {
        for (const part of snapshot.parts) applyHistorySnapshot(part);
        return;
      }
      if (snapshot.kind === "regionDrafts") {
        restorePhiDeveloperRegionDrafts(snapshot.drafts);
        return;
      }
      if (snapshot.kind === "navigation") {
        restorePhiBuilderNavigationDraft(snapshot.navKey, snapshot.draft);
        return;
      }
      if (snapshot.kind === "areaRootRoute") {
        // Without a history context of its own, so restoring does not record a step back to here.
        setPhiDeveloperBuilderAreaRootRoute(snapshot.area, snapshot.rootRoute);
        return;
      }
      if (snapshot.kind === "areaMeta") {
        restorePhiDeveloperBuilderAreaMeta(snapshot.area, snapshot.meta);
        return;
      }
      if (snapshot.kind === "modules") {
        markPhiBuilderModuleAreasDirty(Object.keys(snapshot.moduleIdsByArea) as PhiDeveloperBuilderArea[]);
        setPhiWorkspaceModuleSelection(Object.fromEntries(Object.entries(snapshot.moduleIdsByArea).map(([area, moduleIds]) => [
          area,
          // `null` recorded "no selection stored", which resolves to the Area's default set.
          moduleIds ? [...moduleIds] : createPhiDefaultAreaRuntimeModuleIds(area as PhiDeveloperBuilderArea),
        ])));
        return;
      }
      restorePhiBuilderPageMetaDrafts(snapshot.drafts);
    };

    /*
     * An undo says what it took back. The canvas changes in place, and a step that moved a node out of
     * view -- or changed a Region nobody is looking at -- would otherwise look like nothing happened.
     */
    if (command === "undo" || command === "redo") {
      const entry = command === "undo"
        ? phiBuilderHistory.undo(historyContext, applyHistorySnapshot)
        : phiBuilderHistory.redo(historyContext, applyHistorySnapshot);
      if (entry) {
        showMessage({ level: "info", content: formatPhiHistoryMoveMessage(historyLabels, command, entry.action) });
      }
      return;
    }

    setActiveDraftAction(command);
    const action =
      command === "preview"
        ? runPreviewCommand(workspaceKind)
        : command === "withdraw"
          ? runWithdrawCommand()
          : runDraftCommand(command, workspaceKind);

    action
      .catch((error) => {
        if (
          error instanceof PhiBuilderAreaStructureTakenError &&
          (command === "save" || command === "publish" || command === "submit")
        ) {
          confirmClearStoredStructure(error, command, workspaceKind);
          return;
        }
        const fallback =
          command === "save"
            ? "CMS draft save failed."
            : command === "publish"
              ? "CMS publish failed."
              : command === "submit"
                ? releaseLabels.submitFailed
                : command === "withdraw"
                  ? releaseLabels.withdrawFailed
                  : "Draft preview failed.";
        showMessage({ level: "error", content: error instanceof Error ? error.message : fallback });
      })
      .finally(() => {
        setActiveDraftAction(null);
      });
  }

  return { confirmResetPage, runBuilderCommand, confirmDialog: <>{confirmDialog}{textsDialog}</> };
}
