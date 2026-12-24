"use client";

import { readPhiCmsRefusalMessage } from "../../../helpers/cms-refusal";
import {
  materializePhiBuilderNavigationSurface,
  requirePhiBuilderNavigationScopeKey,
  type PhiBuilderNavigationItem,
  type PhiBuilderNavigationTree,
} from "../../../helpers/cms-navigation-catalog";
import type {
  PhiCmsNavigationFolderTarget,
  PhiCmsNavigationCustomItem,
  PhiCmsNavigationItemOverride,
  PhiCmsNavigationOverlay,
  PhiCmsResolvedNavigationSurface,
} from "../../../types/cms-module-descriptors";
import type { PhiCmsInstanceId } from "../../../types/cms-instance-id";

type NavigationReadPayload = {
  key?: string;
  revisionId?: number | null;
  nextNodeSequence?: number | null;
  overlay?: PhiCmsNavigationOverlay | null;
  error?: string;
  code?: string;
  details?: string[];
};

async function readJson(response: Response) {
  return (await response.json().catch(() => null)) as NavigationReadPayload | null;
}

async function fetchNavigation(url: string, kind: "draft" | "published"): Promise<NavigationReadPayload | null> {
  const response = await fetch(url, { cache: "no-store" });
  const body = (await readJson(response)) as NavigationReadPayload | null;
  // The published read says "nothing published" with 404; the draft read says "no draft" with `revisionId: null`.
  if (response.status === 404 && kind === "published") {
    return null;
  }
  if (!response.ok) {
    throw new Error(body?.error ?? `Navigation request failed (${response.status}).`);
  }
  return body;
}

async function loadPhiBuilderNavigationOverlay(
  navKey: string,
  kind: "draft" | "published",
) {
  const normalized = requirePhiBuilderNavigationScopeKey(navKey);
  const suffix = kind === "draft" ? "/draft" : "";
  const payload = await fetchNavigation(
    `/api/site/cms/navigation${suffix}?key=${encodeURIComponent(normalized)}`,
    kind,
  );
  if (kind === "draft" && payload?.revisionId === null) {
    return null;
  }
  if (!payload?.overlay) {
    if (kind === "draft") {
      throw new Error("Navigation draft response is missing its overlay.");
    }
    return null;
  }
  return {
    revisionId: Number.isInteger(payload.revisionId) ? (payload.revisionId as number) : null,
    nextNodeSequence: Number.isInteger(payload.nextNodeSequence) ? (payload.nextNodeSequence as number) : null,
    overlay: payload.overlay,
  };
}

export async function loadPhiBuilderNavigationDraft(
  navKey: string,
  descriptorSurface: PhiCmsResolvedNavigationSurface,
) {
  const draft = await loadPhiBuilderNavigationOverlay(navKey, "draft");
  if (draft && draft.revisionId == null) {
    throw new Error("Navigation draft response is missing its revision id.");
  }
  if (draft && (draft.nextNodeSequence == null || draft.nextNodeSequence < 1)) {
    throw new Error("Navigation draft response is missing its next node sequence.");
  }
  return draft
    ? {
        revisionId: draft.revisionId,
        navigation: {
          ...materializePhiBuilderNavigationSurface(descriptorSurface, draft.overlay),
          draftAllocation: {
            revisionId: draft.revisionId!,
            nextNodeSequence: draft.nextNodeSequence!,
          },
          baseRevisionId: draft.revisionId,
        },
      }
    : null;
}

export async function loadPhiBuilderNavigationScope(
  navKey: string,
  descriptorSurface: PhiCmsResolvedNavigationSurface,
): Promise<{ draftRevisionId: number | null; navigation: PhiBuilderNavigationTree }> {
  const draft = await loadPhiBuilderNavigationDraft(navKey, descriptorSurface);
  if (draft) {
    return {
      draftRevisionId: draft.revisionId,
      navigation: draft.navigation,
    };
  }
  const published = await loadPhiBuilderNavigationOverlay(navKey, "published");
  return {
    draftRevisionId: null,
    navigation: {
      ...materializePhiBuilderNavigationSurface(descriptorSurface, published?.overlay ?? null),
      baseRevisionId: published?.revisionId ?? null,
    },
  };
}

type ItemPosition = {
  item: PhiBuilderNavigationItem;
  parentId: PhiCmsInstanceId | null;
  index: number;
};

function collectItemPositions(
  items: readonly PhiBuilderNavigationItem[],
  parentId: PhiCmsInstanceId | null,
  target = new Map<PhiCmsInstanceId, ItemPosition>(),
) {
  items.forEach((item, index) => {
    if (target.has(item.id)) {
      throw new Error(`Navigation contains duplicate item id "${item.id}".`);
    }
    target.set(item.id, {
      item,
      parentId,
      index,
    });
    collectItemPositions(item.children, item.id, target);
  });
  return target;
}

export function buildPhiBuilderNavigationOverlay(
  navigation: PhiBuilderNavigationTree,
): PhiCmsNavigationOverlay {
  const base = materializePhiBuilderNavigationSurface(navigation.descriptorSurface, null);
  const baseByKey = collectItemPositions(base.items, null);
  const currentByKey = collectItemPositions(navigation.items, null);
  for (const [id, current] of currentByKey) {
    if (!baseByKey.has(id) && current.item.source !== "custom") {
      throw new Error(`Navigation item "${id}" is not owned by an active module.`);
    }
    if (baseByKey.has(id) && current.item.source !== "module") {
      throw new Error(`Navigation custom item "${id}" conflicts with an active module item.`);
    }
  }
  const tombstones = [...baseByKey.keys()].filter((itemKey) => {
    const current = currentByKey.get(itemKey);
    return !current || current.item.hidden;
  });
  const itemOverrides: PhiCmsNavigationItemOverride[] = [];
  const customItems: PhiCmsNavigationCustomItem[] = [];
  const buildPlacement = (current: ItemPosition) => ({
    parentId: current.parentId,
    index: current.index,
  });
  for (const [id, current] of currentByKey) {
    const baseline = baseByKey.get(id);
    if (!baseline) {
      if (current.item.source !== "custom") {
        continue;
      }
      if (current.item.hidden) {
        throw new Error(`Navigation custom item "${id}" cannot be tombstoned.`);
      }
      customItems.push({
        id: current.item.id,
        kind: current.item.kind,
        label: current.item.label,
        ...(current.item.icon !== undefined ? { icon: current.item.icon } : {}),
        ...(current.item.kind === "link" && current.item.external === true && current.item.href
          ? { target: { kind: "external" as const, href: current.item.href } }
          : current.item.kind === "link" && current.item.targetReference
            ? {
                target: {
                  kind: "page" as const,
                  reference: current.item.targetReference,
                  /*
                   * Only where the target is not in this Navigation's own Area. Absent is the ordinary
                   * link and means "here", so nothing is written for the case that is nearly all of them.
                   */
                  ...(current.item.targetArea ? { area: current.item.targetArea } : {}),
                },
              }
            : {}),
        ...(current.item.newTab === true ? { newTab: true } : {}),
        placement: buildPlacement(current),
        ...(current.item.kind === "container" && current.item.folder ? { folder: current.item.folder } : {}),
      });
      continue;
    }
    const override: PhiCmsNavigationItemOverride = { id: current.item.id };
    if (current.item.label !== baseline.item.label) {
      override.label = current.item.label;
    }
    if ((current.item.icon ?? null) !== (baseline.item.icon ?? null)) {
      override.icon = current.item.icon ?? null;
    }
    if (
      current.parentId !== baseline.parentId ||
      current.index !== baseline.index
    ) {
      override.placement = {
        ...buildPlacement(current),
      };
    }
    // A Module container's folder is Site-authored; its descriptor never declares one.
    if (current.item.kind === "container" && current.item.folder) {
      override.folder = current.item.folder;
    }
    if (override.label !== undefined || override.icon !== undefined || override.placement || override.folder) {
      itemOverrides.push(override);
    }
  }
  return {
    navKey: requirePhiBuilderNavigationScopeKey(navigation.key) as PhiCmsNavigationOverlay["navKey"],
    ...(navigation.label && navigation.label !== base.label ? { label: navigation.label } : {}),
    itemOverrides,
    customItems,
    tombstones,
  };
}

export async function savePhiBuilderNavigationDraft(navigation: PhiBuilderNavigationTree) {
  const normalizedKey = requirePhiBuilderNavigationScopeKey(navigation.key);
  /*
   * The next node sequence has to be at least what is stored. The allocation the client holds came from
   * the server's last answer and is already that; only a tree with no allocation -- never saved from
   * this client -- asks what the draft or the published overlay stands at. Two reads before every save
   * were the price of asking regardless.
   */
  let requestedNextNodeSequence = navigation.draftAllocation?.nextNodeSequence ?? null;
  if (requestedNextNodeSequence == null) {
    const persistedDraft = await loadPhiBuilderNavigationOverlay(normalizedKey, "draft");
    const source = persistedDraft ?? await loadPhiBuilderNavigationOverlay(normalizedKey, "published");
    requestedNextNodeSequence = Math.max(1, source?.nextNodeSequence ?? 1);
  }
  const response = await fetch("/api/site/cms/navigation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      key: normalizedKey,
      overlay: buildPhiBuilderNavigationOverlay(navigation),
      nextNodeSequence: requestedNextNodeSequence,
      // Core refuses the save when something else is stored by now.
      baseRevisionId: navigation.baseRevisionId,
    }),
  });
  const body = (await readJson(response)) as NavigationReadPayload | null;
  if (!response.ok) {
    throw new Error(readPhiCmsRefusalMessage(body, `Failed to save navigation draft (${response.status}).`));
  }
  const revisionId = Number.isInteger(body?.revisionId) ? (body?.revisionId as number) : null;
  if (revisionId == null || revisionId <= 0) {
    throw new Error("Navigation draft save did not return a revision.");
  }
  const nextNodeSequence = Number.isInteger(body?.nextNodeSequence)
    ? (body?.nextNodeSequence as number)
    : null;
  if (nextNodeSequence == null || nextNodeSequence < 1) {
    throw new Error("Navigation draft save did not return its next node sequence.");
  }
  return { key: normalizedKey, revisionId, nextNodeSequence, carriedOver: readPhiBuilderNavigationCarriedOver(body) };
}

export type PhiBuilderNavigationFolderCarry = {
  key: string;
  /** The revision the carried one was built on: an open tree that stands elsewhere is stale. */
  baseRevisionId: number;
  revisionId: number;
  nextNodeSequence: number;
  folders: { address: string; target: PhiCmsNavigationFolderTarget | null }[];
};

/**
 * The other Navigations a save carried a folder target into. A generic reader of a server answer: an
 * entry that does not read is dropped, since the save itself succeeded either way.
 */
function readPhiBuilderNavigationCarriedOver(body: unknown): PhiBuilderNavigationFolderCarry[] {
  const entries = body && typeof body === "object" ? (body as { carriedOver?: unknown }).carriedOver : null;
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry): PhiBuilderNavigationFolderCarry[] => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    if (typeof record.key !== "string" || !Number.isInteger(record.baseRevisionId) ||
      !Number.isInteger(record.revisionId) || !Number.isInteger(record.nextNodeSequence) || !Array.isArray(record.folders)) return [];
    const folders = record.folders.flatMap((folder): PhiBuilderNavigationFolderCarry["folders"] => {
      if (!folder || typeof folder !== "object") return [];
      const { address, target } = folder as { address?: unknown; target?: unknown };
      if (typeof address !== "string") return [];
      if (target === null) return [{ address, target: null }];
      const candidate = target as { kind?: unknown; reference?: unknown; address?: unknown } | undefined;
      if (candidate?.kind === "page" && typeof candidate.reference === "string") {
        return [{ address, target: { kind: "page", reference: candidate.reference } }];
      }
      if (candidate?.kind === "folder" && typeof candidate.address === "string") {
        return [{ address, target: { kind: "folder", address: candidate.address } }];
      }
      return [];
    });
    return [{
      key: record.key,
      baseRevisionId: record.baseRevisionId as number,
      revisionId: record.revisionId as number,
      nextNodeSequence: record.nextNodeSequence as number,
      folders,
    }];
  });
}

export async function publishPhiBuilderNavigationDraft(navKey: string, revisionId: number) {
  const normalizedKey = requirePhiBuilderNavigationScopeKey(navKey);
  const response = await fetch("/api/site/cms/navigation/publish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key: normalizedKey, revisionId }),
  });
  const body = (await readJson(response)) as NavigationReadPayload | null;
  if (!response.ok) {
    throw new Error(readPhiCmsRefusalMessage(body, `Failed to publish navigation draft (${response.status}).`));
  }
  const publishedRevisionId = Number.isInteger(body?.revisionId) ? (body?.revisionId as number) : null;
  if (publishedRevisionId == null || publishedRevisionId <= 0) {
    throw new Error("Navigation publish did not return a revision.");
  }
  return { key: normalizedKey, revisionId: publishedRevisionId };
}

/** Puts a saved Navigation draft forward for release. */
export async function submitPhiBuilderNavigationDraft(navKey: string, revisionId: number) {
  const response = await fetch("/api/site/cms/navigation/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key: requirePhiBuilderNavigationScopeKey(navKey), revisionId }),
  });
  const body = (await readJson(response)) as NavigationReadPayload | null;
  if (!response.ok) {
    throw new Error(readPhiCmsRefusalMessage(body, `Failed to submit navigation draft (${response.status}).`));
  }
}

export async function deletePhiBuilderNavigationDraft(navKey: string) {
  const normalized = requirePhiBuilderNavigationScopeKey(navKey);
  const response = await fetch(`/api/site/cms/navigation?key=${encodeURIComponent(normalized)}`, {
    method: "DELETE",
  });
  const body = (await readJson(response)) as NavigationReadPayload | null;
  if (!response.ok) {
    throw new Error(body?.error ?? `Failed to reset navigation draft (${response.status}).`);
  }
  return { key: normalized };
}
