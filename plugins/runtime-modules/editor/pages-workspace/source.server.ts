import "server-only";

import { getExactSiteArea, getSiteAreaStructures } from "../../../../gateway/site-area";
import { createPhiModuleMediaLoader } from "../../../../gateway/server-module-media";
import { getSiteCmsPageCatalog } from "../../../../gateway/site-page";
import { fetchPhiSiteApi } from "../../../../gateway/site-api-request";
import { readPhiCmsPageSource, resolvePhiCmsPageFetchPath } from "../../../../server-helpers/cms-page-source.server";
import { resolvePhiAreaRouteScope } from "../../../../server-helpers/cms-request";
import {
  isPhiCmsWidgetAssetWithoutOwnValue,
  resolvePhiCmsStoredWidgetContentBinding,
} from "../../../../helpers/cms-content-binding";
import { readPhiAreaSelectionRuntimeModuleIds } from "../../../../helpers/cms-area-config";
import type { PhiCmsAreaKey } from "../../../../constants/cms-areas";
import type { PhiRuntimeModuleId } from "../../../../types";
import type { PhiRuntimeModuleCatalog, PhiRuntimeModuleDefinition } from "../../../../types/cms-plugins";
import type { PhiCapabilitySnapshot } from "../../../../types/server-capabilities";
import { createPhiPageReference } from "../../../../types/references";
import type { PhiBlockRuntime } from "../../../../types";
import { readPhiRuntimeModuleIdsForArea } from "../../settings";
import type { PhiCmsContentWidgetNode, PhiResolvedCmsRenderableTree } from "../../../../types/cms";
import type { PhiCmsWidgetContentBinding } from "../../../../types/cms-plugins";
import {
  instantiatePhiCmsAreaShellPreset,
  instantiatePhiCmsRoutePreset,
  resolvePhiCmsDescriptorCatalog,
  resolvePhiCmsRoutePreset,
} from "../../descriptor-compiler";
import { PHI_EDITOR_PAGES_SHELL_VALUE } from "../ids";
import { readPhiEditorContentStates, type PhiEditorContentState, type PhiEditorPageText } from "./model";
import type { PhiEditorTextPlace } from "./requests";

/*
 * What the Pages workspace reads, as the reviewer looking: the Page catalog, the Page's (or the Shell's)
 * Working Draft else what is published, else the tree its Module ships, and the content of its bound
 * Widgets. All in the Site's source language, which is what an editor writes.
 */

export type PhiEditorPagesRead = {
  apiBaseUrl: string;
  internalToken: string;
  siteKey: string;
  locale: string;
  cookieHeader: string;
};

export type PhiEditorPageEntry = {
  /** The Page reference, which names a stored Page and a shipped one alike. */
  value: string;
  path: string | null;
  address: string;
  published: boolean;
  ownerModuleId: string | null;
  presetKey: string | null;
  /** The Site stores nothing for the Page: it is shown as its Module ships it. */
  shipped: boolean;
};

/**
 * The Area whose Pages are shown, as a request of it would answer: the Modules it selects, its routes and
 * its effective Shell, compiled from that Area's own catalog. Read on the server only; no Client Module of
 * the Area is reached.
 */
export async function readPhiEditorTargetArea(
  read: PhiEditorPagesRead,
  area: PhiCmsAreaKey,
  editorCatalog: PhiRuntimeModuleCatalog,
  serverCapabilities: PhiCapabilitySnapshot | null,
) {
  const load = editorCatalog.loadTargetAreaCatalog;
  if (!load) throw new Error("This Area host does not offer the Module catalogs of the other Areas.");
  const [runtimeModuleCatalog, stored] = await Promise.all([
    load(area),
    // The read the canvas's Module ids and the Shell's source ask for too, so it is one request.
    getExactSiteArea({ ...read, path: resolvePhiCmsPageFetchPath(area, "/") }),
  ]);
  const catalog = resolvePhiCmsDescriptorCatalog(runtimeModuleCatalog);
  return {
    area,
    catalog,
    ...resolvePhiAreaRouteScope({ runtimeModuleCatalog, catalog, area, read: stored, serverCapabilities }),
  };
}

export type PhiEditorTargetArea = Awaited<ReturnType<typeof readPhiEditorTargetArea>>;

/**
 * The Modules the canvas of an Area's Page is drawn with: the ones the Area's live read says it selects,
 * as far as the Editor Area carries them.
 *
 * Never the catalog: that also holds what every Area has by itself, which a selection may not name. The
 * catalog is the Editor Area's own, so a selected Module of the other Area only is not in it and its
 * Widgets are named in their place.
 */
export async function readPhiEditorCanvasModuleIds(
  read: PhiEditorPagesRead,
  area: PhiCmsAreaKey,
  definitions: readonly PhiRuntimeModuleDefinition[],
) {
  // The read the Shell's source asks for too, so it is one request.
  const stored = await getExactSiteArea({ ...read, path: resolvePhiCmsPageFetchPath(area, "/") });
  return readPhiRuntimeModuleIdsForArea(
    "editor",
    readPhiAreaSelectionRuntimeModuleIds(stored?.modules, area),
    definitions,
  ).moduleIds;
}

const moduleIdentity = (ownerModuleId: string, presetKey: string) => `${ownerModuleId}\n${presetKey}`;

/**
 * The Pages of one Area: what the Site stores, and each Module Page the Area answers on for which it stores
 * nothing. A deleted Page is left out, its Module's included.
 */
export async function readPhiEditorPageEntries(
  read: PhiEditorPagesRead,
  target: PhiEditorTargetArea,
): Promise<PhiEditorPageEntry[]> {
  const pages = await getSiteCmsPageCatalog({ ...read, area: target.area });
  const taken = new Set<string>();
  const stored: PhiEditorPageEntry[] = [];
  for (const page of pages) {
    const ownerModuleId = page.ownerModuleId ?? null;
    const presetKey = page.presetKey ?? null;
    const identity = ownerModuleId && presetKey ? moduleIdentity(ownerModuleId, presetKey) : null;
    // A scope of a Module Page with neither a draft nor a release holds no Page: the shipped one answers.
    if (identity && !page.tombstoned && page.publishedRevisionId == null && page.workingDraftRevisionId == null) {
      continue;
    }
    if (identity) taken.add(identity);
    if (page.tombstoned) continue;
    stored.push({
      value: identity
        ? createPhiPageReference({ kind: "module", ownerModuleId: ownerModuleId!, presetKey: presetKey! })
        : createPhiPageReference({ kind: "site", pageScopeId: page.id }),
      path: page.path,
      address: page.path ?? presetKey ?? String(page.id),
      published: page.publishedRevisionId != null,
      ownerModuleId,
      presetKey,
      shipped: false,
    });
  }
  const shipped = [...target.routeTable.exactByPath]
    .filter(([, { ownerModuleId, presetKey }]) => !taken.has(moduleIdentity(ownerModuleId, presetKey)))
    .map(([path, { ownerModuleId, presetKey }]): PhiEditorPageEntry => ({
      value: createPhiPageReference({ kind: "module", ownerModuleId, presetKey }),
      path,
      address: path,
      published: true,
      ownerModuleId,
      presetKey,
      shipped: true,
    }));
  return [...stored, ...shipped].sort((left, right) => left.address.localeCompare(right.address));
}

/** The Page to open; `null` where the address names one the Area does not have. */
export function resolvePhiEditorPageValue(requested: string | null, pages: readonly PhiEditorPageEntry[]) {
  if (requested === PHI_EDITOR_PAGES_SHELL_VALUE) return requested;
  // A link names a Page by its reference, or by its path where the list it comes from knows no identity.
  const named = pages.find((page) => (requested?.startsWith("/") ? page.path === requested : page.value === requested));
  if (named) return named.value;
  if (requested) return null;
  return (pages.find((page) => page.path === "/") ?? pages[0])?.value ?? PHI_EDITOR_PAGES_SHELL_VALUE;
}

export type PhiEditorPageSource = {
  tree: PhiResolvedCmsRenderableTree | null;
  path: string;
  place: PhiEditorTextPlace;
  /** The Module whose shipped tree is shown; `null` where a stored one is. */
  shippedModuleId: PhiRuntimeModuleId | null;
};

/** An Area's header and footer: the stored effective Shell, its draft first, else as its Module ships it. */
async function readPhiEditorShellSource(
  read: PhiEditorPagesRead,
  target: PhiEditorTargetArea,
  runtime: PhiBlockRuntime,
): Promise<PhiEditorPageSource> {
  const { area, shellBinding } = target;
  const path = resolvePhiCmsPageFetchPath(area, "/");
  const place = { scope: "area" } as const;
  const { ownerModuleId, presetKey } = shellBinding.descriptor;
  const [structure] = await getSiteAreaStructures({ ...read, areas: [{ area, ownerModuleId, presetKey }] });
  const stored = structure?.draft ?? structure?.published ?? target.structure;
  if (stored) return { tree: stored.preset, path, place, shippedModuleId: null };
  const tree = await instantiatePhiCmsAreaShellPreset({
    binding: shellBinding,
    catalog: target.catalog,
    siteId: runtime.site.id,
    path,
    runtime: toPhiEditorTargetRuntime(runtime, area, path),
    loadModuleMedia: createPhiModuleMediaLoader(read.siteKey),
    renderMode: "editor",
  });
  return { tree, path, place, shippedModuleId: ownerModuleId };
}

/** The Editor's request as one of the shown Page: its Area, its address, the Site's source language. */
export function toPhiEditorTargetRuntime(runtime: PhiBlockRuntime, area: PhiCmsAreaKey, path: string): PhiBlockRuntime {
  return {
    ...runtime,
    area,
    locale: { ...runtime.locale, current: runtime.site.sourceLocale },
    page: {
      ...(runtime.page ?? { pageType: 0, titleMsgId: null, descriptionMsgId: null }),
      path,
      record: undefined,
    },
  };
}

export async function readPhiEditorPageSource(
  read: PhiEditorPagesRead,
  target: PhiEditorTargetArea,
  runtime: PhiBlockRuntime,
  pageValue: string,
  pages: readonly PhiEditorPageEntry[],
): Promise<PhiEditorPageSource> {
  if (pageValue === PHI_EDITOR_PAGES_SHELL_VALUE) return readPhiEditorShellSource(read, target, runtime);
  const { area } = target;
  const page = pages.find((entry) => entry.value === pageValue)!;
  const storagePath = page.path ?? "/";
  const fetchPath = resolvePhiCmsPageFetchPath(area, storagePath);
  const place = {
    scope: "page" as const,
    path: page.path,
    ownerModuleId: page.ownerModuleId,
    presetKey: page.presetKey,
  };
  const sourcePreset = page.ownerModuleId && page.presetKey
    ? { ownerModuleId: page.ownerModuleId as PhiRuntimeModuleId, presetKey: page.presetKey }
    : null;
  if (!page.path && !sourcePreset) return { tree: null, path: fetchPath, place, shippedModuleId: null };
  if (!page.shipped) {
    const { draftPage, resolvedPage } = await readPhiCmsPageSource({
      ...read,
      area,
      pageKey: pageValue,
      storagePath,
      fetchPath,
      sourcePreset,
      subject: "editor",
    });
    const tree = (draftPage ?? resolvedPage)?.page;
    if (tree) return { tree, path: fetchPath, place, shippedModuleId: null };
  }
  // Nothing stored: the tree is the one the Page's route ships, where the Area still answers on it.
  const binding = page.path ? resolvePhiCmsRoutePreset(target.routeTable, page.path) : null;
  if (
    !sourcePreset || !binding ||
    binding.descriptor.ownerModuleId !== sourcePreset.ownerModuleId ||
    binding.descriptor.presetKey !== sourcePreset.presetKey
  ) {
    return { tree: null, path: fetchPath, place, shippedModuleId: null };
  }
  const tree = await instantiatePhiCmsRoutePreset({
    binding,
    catalog: target.catalog,
    activeModuleIds: target.activeModuleIds,
    siteId: runtime.site.id,
    path: fetchPath,
    runtime: toPhiEditorTargetRuntime(runtime, area, fetchPath),
    loadModuleMedia: createPhiModuleMediaLoader(read.siteKey),
    renderMode: "editor",
  });
  return { tree, path: fetchPath, place, shippedModuleId: sourcePreset.ownerModuleId };
}

export type PhiEditorBoundWidget = {
  widget: PhiCmsContentWidgetNode;
  binding: PhiCmsWidgetContentBinding;
};

/** The Widgets of a tree that keep content of their own, as their config says now. */
export function listPhiEditorBoundWidgets(
  tree: PhiResolvedCmsRenderableTree,
  bindings: ReadonlyMap<string, PhiCmsWidgetContentBinding>,
): PhiEditorBoundWidget[] {
  return tree.contentWidgets.flatMap((widget) => {
    const binding = resolvePhiCmsStoredWidgetContentBinding(bindings.get(widget.widgetType), widget);
    return binding ? [{ widget, binding }] : [];
  });
}

const PHI_EDITOR_CONTENT_READ_LIMIT = 200;

export async function readPhiEditorContents(read: PhiEditorPagesRead, instanceIds: readonly string[]) {
  const states = new Map<string, PhiEditorContentState>();
  for (let start = 0; start < instanceIds.length; start += PHI_EDITOR_CONTENT_READ_LIMIT) {
    const payload = await fetchPhiSiteApi<unknown>({
      context: "readPhiEditorContents",
      ...read,
      path: "/api/site/editor/content",
      searchParams: new URLSearchParams({
        instanceIds: instanceIds.slice(start, start + PHI_EDITOR_CONTENT_READ_LIMIT).join(","),
      }),
      failure: "Failed to fetch the texts of the Page",
    });
    for (const [instanceId, state] of readPhiEditorContentStates(payload)) states.set(instanceId, state);
  }
  return states;
}

export function buildPhiEditorPageTexts(
  widgets: readonly PhiEditorBoundWidget[],
  states: ReadonlyMap<string, PhiEditorContentState>,
): PhiEditorPageText[] {
  return widgets.map(({ widget, binding }) => {
    const state = states.get(widget.id);
    const configured = isPhiCmsWidgetAssetWithoutOwnValue(binding, widget.config)
      ? null
      : widget.config[binding.sourceField];
    // A content with a version says what the Widget shows, "no image" included; the preset's value stands
    // in only where there is none.
    const value = state && state.currentVersionId != null
      ? state.value
      : typeof configured === "string" || typeof configured === "number" ? configured : null;
    const text = (key: string) => {
      const entry = widget.config[key];
      return typeof entry === "string" && entry ? entry : null;
    };
    return {
      instanceId: widget.id,
      label: widget.label ?? widget.widgetType,
      storage: binding.storage,
      sourceField: binding.sourceField,
      fontSize: text("fontSize"),
      fontFamily: text("fontFamily"),
      value,
      savedValue: value,
      contentId: state?.contentId ?? null,
      versionId: state?.currentVersionId ?? null,
      publishedVersionId: state?.publishedVersionId ?? null,
      submittedVersionId: state?.submittedVersionId ?? null,
      withdrawn: state?.withdrawn ?? false,
      writtenBy: state?.writtenBy ?? null,
      writtenAt: state?.writtenAt ?? null,
      conflict: null,
      reloadKey: 0,
    };
  });
}
