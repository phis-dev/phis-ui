"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { PHI_SIGNAL_VALUE_SCHEMAS, type PhiSignalAddress } from "../../../../types/signals";
import { readPhiDraftStatusSignalValue, type PhiDraftStatusSignalValue } from "../../../../types/draft-status";
import { isPhiBuilderAreaKey, PHI_BUILDER_AREA_KEYS, resolvePhiBuilderAreaAsCmsArea } from "../../../../constants/cms-areas";
import { isPhiRecord } from "../../../../helpers/is-record";
import { usePhiSignalDispatcher, usePhiSignalListener } from "../../../../components/runtime/runtime-signal-bus";
import { usePhiApplicationFeedback } from "../../../../components/runtime/use-phi-application-feedback";
import { resolvePhiBuilderCmsStoragePath } from "../../../../helpers/cms-paths";
import {
  findPhiPageNodePath,
  type PhiPresetPageNode,
} from "../../../../helpers/cms-page-catalog";
import { createPhiBuilderControllerAddress } from "../controller/address";
import { createPhiBuilderHistoryContext, phiBuilderHistory } from "../history";
import {
  clearPhiBuilderDraftAllocation,
  getPhiBuilderDraftContextGeneration,
  invalidatePhiBuilderDraftContext,
  unmarkPhiBuilderModuleArea,
} from "../developer-workspace-store";
import { createPhiBuilderDraftAllocationKey } from "../draft-allocation-key";
import { loadPhiBuilderPersistedPageCatalog } from "../page-catalog-client";
import { formatPhiBuilderNavigationScopeKey } from "../../../../helpers/cms-navigation-catalog";
import {
  buildPhiBuilderModulesDraftsUrl,
  readPhiBuilderModulesDrafts,
  resolvePhiBuilderPageDraftAddress,
} from "../persistence";
import { usePhiBuilderPageTree } from "./page-controller-helpers";
import { storePhiWorkspacePersistedPages } from "../workspace-catalog-actions";
import type {
  PhiDeveloperBuilderArea,
  PhiDeveloperBuilderCommandWorkspace,
  PhiDeveloperBuilderWorkspaceState,
} from "../developer-workspace-types";

type PhiBuilderStoredDraftStatus = {
  requestKey: string;
  status: "draft" | "submitted" | "published" | "error";
  revisionId: number | null;
  error: string | null;
  /** What stands submitted on the target: one entry, or one per Area whose Module selection is. */
  submissions: readonly PhiBuilderStandingSubmission[];
  /** The head of the workspace's undo history when this state was stored. */
  savedHead: unknown;
};

/** A submission standing on a scope, and the address that takes it back. */
export type PhiBuilderStandingSubmission = { revisionId: number; withdrawUrl: string };

const NO_SUBMISSIONS: readonly PhiBuilderStandingSubmission[] = [];

/** The submit address of an Area's Module selection, with the submitted revision it has to name. */
function buildModulesWithdrawUrl(area: PhiDeveloperBuilderArea, revisionId: number) {
  const params = new URLSearchParams({
    area: resolvePhiBuilderAreaAsCmsArea(area),
    revisionId: String(revisionId),
  });
  return `/api/site/cms/area/modules/submit?${params.toString()}`;
}

/** The submit address of a draft read's scope, with the submitted revision it has to name. */
function buildWithdrawUrl(draftUrl: string, revisionId: number) {
  const [path, query] = draftUrl.split("?");
  const params = new URLSearchParams(query);
  params.delete("fields");
  params.set("revisionId", String(revisionId));
  return `${path!.replace(/\/draft$/, "/submit")}?${params.toString()}`;
}

function isPhiRevisionId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

type PhiBuilderDraftRead = {
  revisionId: number | null;
  submission: PhiBuilderStandingSubmission | null;
  error: string | null;
  failed: boolean;
};

/** One draft read: the open Draft and the submission standing on the scope, both stated, `null` where none. */
async function readPhiBuilderDraft(url: string): Promise<PhiBuilderDraftRead> {
  const failed = (error: string | null) => ({ revisionId: null, submission: null, error, failed: true });
  try {
    const response = await fetch(url, { method: "GET", cache: "no-store" });
    const body = (await response.json().catch(() => null)) as
      | { revisionId?: unknown; submission?: unknown; error?: string }
      | null;
    if (!response.ok) {
      return failed(body?.error ?? null);
    }
    const revisionId = body?.revisionId;
    const submitted = body?.submission === null
      ? null
      : (body?.submission as { revisionId?: unknown } | undefined)?.revisionId;
    if (
      !(revisionId === null || isPhiRevisionId(revisionId)) ||
      !(submitted === null || isPhiRevisionId(submitted))
    ) {
      return failed(null);
    }
    return {
      revisionId,
      submission: submitted === null
        ? null
        : { revisionId: submitted, withdrawUrl: buildWithdrawUrl(url, submitted) },
      error: null,
      failed: false,
    };
  } catch (error) {
    return failed(error instanceof Error ? error.message : null);
  }
}

/** The Module selections of several Areas, read in one request: one state per Area. */
async function readPhiBuilderModulesStatus(areas: readonly PhiDeveloperBuilderArea[]): Promise<PhiBuilderDraftRead[]> {
  try {
    return (await readPhiBuilderModulesDrafts(areas)).map(({ area, draft, submittedRevisionId }) => ({
      revisionId: draft?.revisionId ?? null,
      submission: submittedRevisionId === null
        ? null
        : { revisionId: submittedRevisionId, withdrawUrl: buildModulesWithdrawUrl(area, submittedRevisionId) },
      error: null,
      failed: false,
    }));
  } catch (error) {
    return [{ revisionId: null, submission: null, error: error instanceof Error ? error.message : null, failed: true }];
  }
}

/** A history scope nothing records into, for the screens that report no draft. */
/** What `captureHistoryHead` hands out and `reportSaved` takes back; opaque to everyone in between. */
export type PhiBuilderSavedHistoryHead = { readonly head: unknown };

const PHI_BUILDER_NO_DRAFT_HISTORY_CONTEXT = "draft-status:none";

type PhiBuilderDraftStatusTarget = {
  /** Where the stored state is read; doubles as the identity of what is being reported on. */
  url: string;
  /** The Areas whose Module selections `url` reads together, the one on screen first. */
  moduleAreas?: readonly PhiDeveloperBuilderArea[];
  subject: string;
  historyContext: string;
};

function resolveTarget(
  workspace: PhiDeveloperBuilderCommandWorkspace,
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  navKey: string,
  pages: PhiPresetPageNode[],
  state: PhiDeveloperBuilderWorkspaceState,
): PhiBuilderDraftStatusTarget | null {
  if (workspace === "navigation") {
    return {
      url: `/api/site/cms/navigation/draft?key=${encodeURIComponent(navKey)}`,
      subject: navKey,
      historyContext: createPhiBuilderHistoryContext({ workspace, area, navKey }),
    };
  }

  if (workspace === "pages") {
    if (!state.catalogHydrated || !state.pageCatalogHydratedByArea[area] || !pageKey) {
      return null;
    }
    /*
     * A Page key the Area's catalog does not hold yet is a moment, like the catalog not being hydrated:
     * opened as `/builder/phis/ui/pages?phiBuilderArea=app`, the server stands on the Area's root, which
     * the client's catalog leaves out while it forwards, and the workspace moves to an offered Page right
     * after. Asking the catalog for the storage path of that key threw during render and took the whole
     * Builder down with a 500.
     */
    if (!findPhiPageNodePath(pages, pageKey)) {
      return null;
    }
    const storagePath = resolvePhiBuilderCmsStoragePath(area, pageKey, pages);
    // Addressed the way a save addresses it: asking a moved Module Page by path reported it published.
    const address = { area, ...resolvePhiBuilderPageDraftAddress(area, pageKey, pages) };
    return {
      url: `/api/site/cms/page/draft?${new URLSearchParams({ ...address, fields: "head" }).toString()}`,
      subject: area === "public" ? storagePath : `${area}${storagePath}`,
      historyContext: createPhiBuilderHistoryContext({ workspace, area, pageKey }),
    };
  }

  if (workspace === "structure" || workspace === "modules") {
    if (!state.catalogHydrated) {
      return null;
    }
    /*
     * The Module selection has its own Draft, stored apart from the structure and naming no shell, so it
     * reports its own status: asking the structure endpoint here would show the shell's Draft on a page
     * that cannot save one. The structure's Draft is asked under the shell the Area takes.
     */
    if (workspace === "modules") {
      // The selection is one for the Site: what waits or stands submitted for any Area counts.
      const moduleAreas = [
        area,
        ...(PHI_BUILDER_AREA_KEYS as readonly PhiDeveloperBuilderArea[]).filter((key) => key !== area),
      ];
      return {
        url: buildPhiBuilderModulesDraftsUrl(moduleAreas),
        moduleAreas,
        subject: area === "public" ? "/" : `${area}/`,
        historyContext: createPhiBuilderHistoryContext({ workspace }),
      };
    }
    const sourcePreset = state.areaPresetSourcesByArea[area] ?? null;
    if (!sourcePreset) {
      throw new Error(`Builder target Area "${area}" has no source preset identity.`);
    }
    const query = new URLSearchParams({
      area,
      ownerModuleId: sourcePreset.ownerModuleId,
      presetKey: sourcePreset.presetKey,
      fields: "head",
    }).toString();
    return {
      url: `/api/site/cms/area/draft?${query}`,
      subject: area === "public" ? "/" : `${area}/`,
      historyContext: createPhiBuilderHistoryContext({ workspace, area }),
    };
  }

  return null;
}

/**
 * The draft state of the workspace on screen, stated for the Core Draft Status Widget.
 *
 * What is stored is read here once per workspace target -- the Area shell, its Module selection, a
 * Page, a Navigation -- and kept as the saved state; a save or a publish replaces it through
 * `reportSaved`, and a submit or a withdrawal reads it again (`reread`). A submission the Draft has not
 * moved past reads as `submitted`. `unsaved` is the history having moved since: the head of the workspace's undo history
 * is remembered with every saved state, and any record, undo or redo that leaves a different head
 * standing means what is on screen is in no stored revision. Undoing back to the saved head is saved
 * again.
 *
 * Every change is broadcast; a Widget that mounts asks on `draftStatus`/`activate` and is answered
 * alone.
 */
export function usePhiBuilderDraftStatusController({
  commandWorkspace,
  effectiveArea,
  effectiveNavKey,
  effectivePageKey,
  state,
}: {
  commandWorkspace: PhiDeveloperBuilderCommandWorkspace;
  effectiveArea: PhiDeveloperBuilderArea;
  effectiveNavKey: string;
  effectivePageKey: string;
  state: PhiDeveloperBuilderWorkspaceState;
}) {
  const dispatchSignal = usePhiSignalDispatcher();
  const { showMessage } = usePhiApplicationFeedback();
  const pageTree = usePhiBuilderPageTree(effectiveArea, state);
  const target = resolveTarget(
    commandWorkspace,
    effectiveArea,
    effectivePageKey,
    effectiveNavKey,
    pageTree,
    state,
  );
  const targetUrl = target?.url ?? null;
  const subject = target?.subject ?? null;
  const historyContext = target?.historyContext ?? null;
  const requestKey = targetUrl === null || historyContext === null
    ? null
    : `${targetUrl}:${getPhiBuilderDraftContextGeneration(historyContext)}`;
  const [stored, setStored] = useState<PhiBuilderStoredDraftStatus | null>(null);
  /*
   * The history head each target was last saved or first read at. The status is read again whenever the
   * target changes -- an Area switched away from and back -- and taking the head at that moment called
   * every edit made before it saved: back on an Area with an unsaved edit, the badge said "Published".
   * A target keeps its saved head until a revision action replaces that editing context.
   */
  const savedHeadsRef = useRef(new Map<string, { requestKey: string; head: unknown }>());
  const moduleAreasKey = target?.moduleAreas?.join(",") ?? null;
  /* Counted up by a submit or a withdrawal; the saved head of the target stays as it is. */
  const [readCount, setReadCount] = useState(0);
  const historyHead = phiBuilderHistory.useHead(historyContext ?? PHI_BUILDER_NO_DRAFT_HISTORY_CONTEXT);

  // What is on screen now; a save reports from the render that started it.
  const requestKeyRef = useRef(requestKey);
  useEffect(() => {
    requestKeyRef.current = requestKey;
  }, [requestKey]);

  useEffect(() => {
    if (targetUrl === null || requestKey === null || historyContext === null) {
      return;
    }
    let cancelled = false;
    const settle = (next: Omit<PhiBuilderStoredDraftStatus, "requestKey" | "savedHead">) => {
      if (cancelled) {
        return;
      }
      const saved = savedHeadsRef.current.get(targetUrl);
      const savedHead = saved?.requestKey === requestKey ? saved.head
        : saved ? null : phiBuilderHistory.getHead(historyContext);
      savedHeadsRef.current.set(targetUrl, { requestKey, head: savedHead });
      setStored({ requestKey, ...next, savedHead });
    };

    const reading = moduleAreasKey === null
      ? readPhiBuilderDraft(targetUrl).then((read) => [read])
      : readPhiBuilderModulesStatus(moduleAreasKey.split(",") as PhiDeveloperBuilderArea[]);
    void reading.then((reads) => {
      const failure = reads.find((read) => read.failed);
      if (failure) {
        settle({ status: "error", revisionId: null, submissions: NO_SUBMISSIONS, error: failure.error });
        return;
      }
      const submissions = reads.flatMap((read) => (read.submission ? [read.submission] : []));
      const revisionId = reads.find((read) => read.revisionId !== null)?.revisionId ?? null;
      const movedOn = reads.some((read) =>
        read.revisionId !== null && read.revisionId !== read.submission?.revisionId);
      if (submissions.length > 0 && !movedOn) {
        settle({ status: "submitted", revisionId: submissions[0]!.revisionId, submissions, error: null });
        return;
      }
      settle({ status: revisionId === null ? "published" : "draft", revisionId, submissions, error: null });
    });

    return () => {
      cancelled = true;
    };
  }, [historyContext, moduleAreasKey, readCount, requestKey, targetUrl]);

  const current: PhiDraftStatusSignalValue | null =
    stored === null || stored.requestKey !== requestKey || subject === null
      ? null
      : stored.status === "error"
        ? { status: "error", revisionId: null, subject, error: stored.error }
        : historyHead !== stored.savedHead
          ? { status: "unsaved", revisionId: stored.revisionId, subject }
          : { status: stored.status, revisionId: stored.revisionId, subject };

  const emitTo = useCallback((
    receiver: PhiSignalAddress | "broadcast",
    value: PhiDraftStatusSignalValue,
    correlationId?: string,
  ) => {
    dispatchSignal({
      scope: "area",
      channel: "draftStatus",
      action: "change",
      value,
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.revisionsDraftStatus,
      sender: createPhiBuilderControllerAddress(),
      receiver,
      correlationId,
      timestamp: Date.now(),
    });
  }, [dispatchSignal]);

  const serialized = current === null ? null : JSON.stringify(current);
  useEffect(() => {
    if (serialized !== null) {
      emitTo("broadcast", JSON.parse(serialized) as PhiDraftStatusSignalValue);
    }
  }, [emitTo, serialized]);

  usePhiSignalListener(
    (signal) => {
      if (
        signal.scope === "area" &&
        signal.channel === "draftStatus" &&
        signal.action === "change" &&
        signal.valueSchema === PHI_SIGNAL_VALUE_SCHEMAS.revisionsDraftStatus &&
        signal.receiver === "broadcast" &&
        signal.sender !== createPhiBuilderControllerAddress() &&
        isPhiRecord(signal.value)
      ) {
        // Revisions names the exact draft it replaced. Ordinary status messages describe the canvas.
        const { area, pageKey, areaModules, navKey } = signal.value as Record<string, unknown>;
        const status = readPhiDraftStatusSignalValue(signal.value)?.status;
        if (!isPhiBuilderAreaKey(area) || (status !== "draft" && status !== "published")) {
          return;
        }
        if (typeof navKey === "string") {
          // Revisions names a Navigation by its key within the Area.
          invalidatePhiBuilderDraftContext({
            workspace: "navigation",
            area,
            navKey: formatPhiBuilderNavigationScopeKey(resolvePhiBuilderAreaAsCmsArea(area), navKey),
          });
        } else if (areaModules === true) {
          unmarkPhiBuilderModuleArea(area);
          clearPhiBuilderDraftAllocation(createPhiBuilderDraftAllocationKey(area, "", "modules"));
        } else if (typeof pageKey === "string") {
          invalidatePhiBuilderDraftContext({ workspace: "pages", area, pageKey });
          /*
           * The Page's entry in the Area's catalog -- its scope id, pointers, deletion and pending path --
           * is the server's as well: a reset deletes the scope, a restore moves its working draft. The
           * catalog is read once per Area, so it is read again here, or Pages keeps the replaced entry.
           */
          void loadPhiBuilderPersistedPageCatalog(area, { refresh: true })
            .then((pages) => storePhiWorkspacePersistedPages(area, pages))
            .catch((error: unknown) => {
              showMessage({
                level: "error",
                content: error instanceof Error ? error.message : "Failed to load page catalog.",
              });
            });
        } else {
          invalidatePhiBuilderDraftContext({ workspace: "structure", area });
        }
        return;
      }
      if (
        signal.scope !== "area" ||
        signal.channel !== "draftStatus" ||
        signal.action !== "activate" ||
        signal.receiver !== createPhiBuilderControllerAddress() ||
        signal.sender == null
      ) {
        return;
      }
      // Not read yet: the broadcast that follows the read reaches the Widget that asked as well.
      if (current !== null) {
        emitTo(signal.sender, current, signal.correlationId);
      }
    },
    undefined,
    createPhiBuilderControllerAddress(),
  );

  /**
   * The head of the workspace's undo history, taken as a save or publish begins -- before the drafts
   * are read for the payload. A save awaits the server, and an edit made while it waits is in no stored
   * revision; stamping the head from after the await would have called that edit saved, and a reload
   * would have dropped it without a word. The token goes back in through `reportSaved`.
   */
  const captureHistoryHead = useCallback((): PhiBuilderSavedHistoryHead => ({
    head: historyContext === null ? null : phiBuilderHistory.getHead(historyContext),
  }), [historyContext]);

  /** A save or publish of the workspace on screen: the state it stored, and the head it was taken at. */
  function reportSaved(
    status: "draft" | "published",
    revisionId: number | null,
    savedAt: PhiBuilderSavedHistoryHead,
  ) {
    if (targetUrl === null || requestKey === null) {
      return;
    }
    savedHeadsRef.current.set(targetUrl, { requestKey, head: savedAt.head });
    // Left meanwhile: the status shown is another target's, and coming back reads this one again.
    if (requestKey !== requestKeyRef.current) {
      return;
    }
    // A save leaves a submission standing; a publish answers it.
    setStored((previous) => ({
      requestKey,
      status,
      revisionId,
      error: null,
      submissions: status === "published" || previous?.requestKey !== requestKey
        ? NO_SUBMISSIONS
        : previous.submissions,
      savedHead: savedAt.head,
    }));
  }

  /**
   * Reads the stored state again, after a submit or a withdrawal changed it. `savedAt` is given where a
   * save went with it; without one, edits not saved stay unsaved.
   */
  function reread(savedAt?: PhiBuilderSavedHistoryHead) {
    if (targetUrl !== null && requestKey !== null && savedAt) {
      savedHeadsRef.current.set(targetUrl, { requestKey, head: savedAt.head });
    }
    setReadCount((count) => count + 1);
  }

  /** Whether what is on screen is in no stored revision -- what a preview of the saved draft leaves out. */
  const hasUnsavedChanges = current?.status === "unsaved";

  const submissions = stored === null || stored.requestKey !== requestKey ? NO_SUBMISSIONS : stored.submissions;

  return { captureHistoryHead, reportSaved, reread, submissions, hasUnsavedChanges };
}
