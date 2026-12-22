"use client";

import type { PhiBuilderNavigationTree } from "../../../helpers/cms-navigation-catalog";
import type { PhiAreaRootRoute, PhiAreaMeta } from "../../../helpers/cms-area-config";
import type { PhiRuntimeModuleId } from "../../../types";
import type {
  PhiDeveloperBuilderArea,
  PhiDeveloperBuilderPageMetaDraft,
  PhiDeveloperBuilderRegionDraft,
  PhiDeveloperBuilderWorkspaceState,
} from "./developer-workspace-types";
import { createPhiHistoryStore } from "../../../components/state/history-store";
import type { PhiHistoryAction } from "../../../components/widgets/label-types/history";

export type PhiBuilderHistoryWorkspace = "structure" | "pages" | "navigation" | "modules";

export type PhiBuilderHistorySnapshot =
  | {
      kind: "regionDrafts";
      drafts: Record<string, PhiDeveloperBuilderRegionDraft | null>;
    }
  | {
      kind: "navigation";
      navKey: string;
      draft: PhiBuilderNavigationTree | null;
    }
  | {
      /** The meta drafts of the Pages one edit touched; `null` is a Page that had none. */
      kind: "pageMeta";
      drafts: Record<string, PhiDeveloperBuilderPageMetaDraft | null>;
    }
  | {
      /**
       * The Module selection of the Areas one edit touched, and nothing else.
       *
       * A `"workspace"` snapshot restores every field it captured, so bundling the selection in there
       * would mean an unrelated Page-meta undo puts a stale selection back. This kind carries only the
       * Areas the recorded edit actually changed: a per-Area checkbox records one, the module-wide
       * switch records every eligible Area in a single entry, so one undo takes the whole gesture back
       * instead of leaving the partial state the gesture was meant to avoid.
       */
      kind: "modules";
      moduleIdsByArea: Readonly<
        Partial<Record<PhiDeveloperBuilderArea, readonly PhiRuntimeModuleId[] | null>>
      >;
    }
  | {
      /**
       * What the Shell says about itself, which its canvas does not carry.
       *
       * The root route and the SEO answers live in the Area's config rather than in its Region tree, so
       * a `"regionDrafts"` snapshot walks straight past them -- which is why choosing a landing was the
       * one edit in `/shells` that could not be taken back. They are two kinds rather than one because
       * they are two sentences: an undo of the front door should not also move the Site's description.
       *
       * `undefined` is a value here and not an omission: it restores "this session never touched the
       * Area", which is a different state from `null`, the Builder asking for the shipped default back.
       */
      kind: "areaRootRoute";
      area: PhiDeveloperBuilderArea;
      rootRoute: PhiAreaRootRoute | null | undefined;
    }
  | {
      kind: "areaMeta";
      area: PhiDeveloperBuilderArea;
      meta: PhiAreaMeta | null | undefined;
    }
  | {
      /**
       * Several of the kinds above, taken back as one step.
       *
       * For a gesture that writes into more than one place at once -- the Area settings dialog answers
       * the root route and the SEO answers in one press of OK. Two entries made that one press two
       * undos, and the first of them left a state the author never saw. The parts touch disjoint state,
       * so the order they are put back in does not matter.
       */
      kind: "composite";
      parts: readonly Exclude<PhiBuilderHistorySnapshot, { kind: "composite" }>[];
    };

/**
 * What one draft write records, so it can be taken back: the history it belongs to, the step it was,
 * and -- for a control that writes while it is being used -- the gesture it continues
 * (`PhiHistoryEntry.coalesceKey`). A write without it is not recorded, which is how undo itself and the
 * first load of a draft put state back without making a step of it.
 */
export type PhiBuilderHistoryRecording = {
  context: string;
  action: PhiHistoryAction;
  coalesceKey?: string;
};

export const phiBuilderHistory = createPhiHistoryStore<PhiBuilderHistorySnapshot, PhiHistoryAction>(
  "@phis/ui/builder-history",
);

export function createPhiBuilderHistoryContext(input:
  // The Modules workspace edits every Area at once, so it names none.
  | { workspace: "modules" }
  | {
    workspace: Exclude<PhiBuilderHistoryWorkspace, "modules">;
    area: PhiDeveloperBuilderArea;
    pageKey?: string | null;
    navKey?: string | null;
  }) {
  if (input.workspace === "structure") {
    return `structure:${input.area}`;
  }
  if (input.workspace === "navigation") {
    return `navigation:${input.area}:${input.navKey?.trim() || "default"}`;
  }
  if (input.workspace === "modules") {
    // The Modules workspace edits the site-wide activation matrix, so its history is one context:
    // an undo there means "the last Module change", regardless of which Area it landed in.
    return "modules:site";
  }
  return `pages:${input.area}:${input.pageKey?.trim() || "/"}`;
}

export function createPhiBuilderRegionHistoryContext(input: {
  area: PhiDeveloperBuilderArea;
  pageKey: string;
  pageScoped: boolean;
}) {
  return createPhiBuilderHistoryContext({
    workspace: input.pageScoped ? "pages" : "structure",
    area: input.area,
    pageKey: input.pageKey,
  });
}

export function capturePhiBuilderPageMetaHistoryState(
  state: Pick<PhiDeveloperBuilderWorkspaceState, "pageMetaDrafts">,
  draftKey: string,
): Extract<PhiBuilderHistorySnapshot, { kind: "pageMeta" }> {
  return { kind: "pageMeta", drafts: { [draftKey]: state.pageMetaDrafts[draftKey] ?? null } };
}

export function capturePhiBuilderModulesHistoryState(
  state: Pick<PhiDeveloperBuilderWorkspaceState, "runtimeModuleIdsByArea">,
  areas: readonly PhiDeveloperBuilderArea[],
): Extract<PhiBuilderHistorySnapshot, { kind: "modules" }> {
  const moduleIdsByArea: Partial<
    Record<PhiDeveloperBuilderArea, readonly PhiRuntimeModuleId[] | null>
  > = {};
  for (const area of areas) {
    moduleIdsByArea[area] = state.runtimeModuleIdsByArea?.[area] ?? null;
  }
  return { kind: "modules", moduleIdsByArea };
}
