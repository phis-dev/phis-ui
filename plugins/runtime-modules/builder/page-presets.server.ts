import "server-only";

import { PHI_PAGE_SHARE_IMAGE_CONFIG_KEY, readPhiShareImage, type PhiShareImage } from "../../../types/link-preview";
import { applyPhiPresetTreeCurrentContent } from "../../../server-helpers/cms-bound-content";
import { cache } from "react";
import { cookies } from "next/headers";

import { PhiCmsFlags, PhiCmsStatus } from "../../../constants/phi-cms";
import { hasPhiFlag } from "../../../helpers/flags";
import type { PhiBlockRuntime } from "../../../types/widget-runtime";
import type { PhiRuntimeModuleCatalog, PhiRuntimeModuleId } from "../../../types";
import type { PhiCmsRoutePresetBinding } from "../../../types/cms-module-descriptors";
import type { PhiCmsPageRecordDescriptor } from "../../../types/record-provider";
import { getCurrentCmsPageDraft, getResolvedCmsPage, getSiteCmsPageCatalog } from "../../../gateway/site-page";
import type { PhiDeveloperBuilderArea, PhiDeveloperBuilderRegionDraft } from "./developer-workspace-types";
import { buildPhiBuilderModulePresetPagesByArea } from "./page-preset-catalog.server";
import {
  resolvePhiBuilderActivePageCatalog,
  resolvePhiBuilderCmsStoragePathForCatalog,
} from "../../../helpers/cms-page-catalog";
import { buildPhiProjectedBuilderRegionDrafts } from "./draft-background-assets.server";
import { PHI_BUILDER_PAGE_REGION_KEYS } from "./region-keys";
import {
  PHI_BUILDER_AREA_SEARCH_PARAM,
  PHI_BUILDER_PAGE_SEARCH_PARAM,
  PHI_BUILDER_RUNTIME_MODULES_SEARCH_PARAM,
  normalizePhiBuilderAreaSearchParam,
  normalizePhiBuilderPageSearchParam,
  normalizePhiBuilderRuntimeModuleIdsSearchParam,
} from "../../../helpers/cms-scope-search-params";
import {
  compilePhiCmsActiveRouteTable,
  instantiatePhiCmsRoutePreset,
  resolvePhiCmsDescriptorCatalog,
  resolvePhiCmsRoutePreset,
  resolvePhiCmsRoutePresetByPageId,
} from "../../../plugins/runtime-modules/descriptor-compiler";
import { resolvePhiBuilderAreaAsCmsArea } from "../../../constants/cms-areas";
import { listPhiAlwaysActiveRuntimeModuleIds } from "../settings";
import { createPhiPresetCmsPageId, isPhiCmsInstanceId } from "../../../types/cms-instance-id";
import {
  buildPhiBuilderAreaLandingSelection,
  buildPhiBuilderRuntimeModulesConfigForArea,
} from "./area-shell-presets.server";
import { readPhiServerApiCredentials } from "../../../helpers/phis-server-credentials";
import { createPhiModuleMediaLoader } from "../../../gateway/server-module-media";
import type { PhiCmsTreeControllerSettings } from "../../../types/cms";

export type PhiBuilderPageDraftsByScope = Partial<
  Record<PhiDeveloperBuilderArea, Partial<Record<string, PhiDeveloperBuilderRegionDraft | null>>>
>;

export type PhiBuilderPageDraftsMapByScope = Partial<
  Record<PhiDeveloperBuilderArea, Partial<Record<string, Record<string, PhiDeveloperBuilderRegionDraft> | null>>>
>;

type PhiBuilderCurrentPageDrafts = {
  area: PhiDeveloperBuilderArea;
  pageKey: string;
  drafts: Record<string, PhiDeveloperBuilderRegionDraft>;
};

export type PhiBuilderPageMeta = {
  title: string | null;
  description: string | null;
  isDeleted?: boolean;
  /**
   * Whether the Page may be found, resolved down the same chain the titles take: the Page as it is
   * stored answers, and where nothing is stored the route's own default does.
   *
   * Always a decided value rather than a maybe. The dialog shows a switch and a switch is always in a
   * position, so the question of what an unanswered Page means is settled here, once, instead of at
   * every place that reads it.
   */
  index: boolean;
  /**
   * What the Page tells its Controllers, from the same chain: the stored Page, else the route's tree.
   * Carried into the Page's next save, which states the tree whole.
   */
  controllerSettings: PhiCmsTreeControllerSettings;
  /**
   * The picture a link to the Page shows (`page.layoutConfig.shareImage`), from the same chain. No dialog
   * field states it yet -- a preset, a Module or an agent does -- so it is carried into the next save, which
   * states the Page's config whole.
   */
  shareImage: PhiShareImage | null;
};

/**
 * The Area's routes as the Builder's server half must see them: the table the reader compiles.
 *
 * Three answers from the Area's own config decide which Page answers where -- the Module selection, the
 * addresses assigned to contested Public routes, and which application for `/` was accepted. Leaving the
 * last one out made this side compute "nobody was ever asked" while the Client had the Site's answer in
 * front of it: with two Modules offering a landing, the Page an author opened was then a Page this table
 * did not contain at all, and every lookup of it threw.
 *
 * Compiled once per Area and request, because both callers below want the same table and a second
 * compilation is a second chance to disagree.
 */
const resolvePhiBuilderAreaRouteTable = cache(async function resolvePhiBuilderAreaRouteTable(
  runtime: PhiBlockRuntime,
  area: PhiDeveloperBuilderArea,
  runtimeModuleCatalog: PhiRuntimeModuleCatalog,
) {
  const [modulesConfig, landingSelection] = await Promise.all([
    buildPhiBuilderRuntimeModulesConfigForArea(runtime, area, runtimeModuleCatalog),
    buildPhiBuilderAreaLandingSelection(runtime, area, runtimeModuleCatalog),
  ]);
  /*
   * The Modules the Builder is drafting for this Area, when it names them, rather than the saved ones.
   *
   * The canvas renders the drafted set (pages-workspace.tsx), and so does the Page tree the Client
   * picks from. Compiled from the saved set instead, a Page only a freshly switched-on Module brings
   * -- `/home` of a Site Module -- was a stale address here: the scope fell back to the Area root
   * while the Client kept the Page it had asked for, and the canvas waited for a scope that never came.
   */
  const searchParams = runtime.request?.searchParams ?? {};
  const draftedArea =
    normalizePhiBuilderAreaSearchParam(searchParams[PHI_BUILDER_AREA_SEARCH_PARAM]) ?? "public";
  const draftedModuleIds = draftedArea === area
    ? normalizePhiBuilderRuntimeModuleIdsSearchParam(
      searchParams[PHI_BUILDER_RUNTIME_MODULES_SEARCH_PARAM],
    )
    : null;
  const activeModuleKeys = new Set(draftedModuleIds ?? modulesConfig.moduleIds);
  if (!runtimeModuleCatalog.platformModuleId) {
    throw new Error("Builder runtime catalog has no Platform contribution.");
  }
  activeModuleKeys.add(runtimeModuleCatalog.platformModuleId);
  const cmsArea = resolvePhiBuilderAreaAsCmsArea(area);
  for (const moduleId of listPhiAlwaysActiveRuntimeModuleIds(
    cmsArea,
    [...runtimeModuleCatalog.values()].map((entry) => entry.definition),
  )) {
    activeModuleKeys.add(moduleId);
  }
  const catalog = resolvePhiCmsDescriptorCatalog(runtimeModuleCatalog);
  const areaDefinition = catalog.areaDefinitions.get(cmsArea);
  if (!areaDefinition) {
    throw new Error(`Builder target Area "${cmsArea}" is not declared.`);
  }
  activeModuleKeys.add(areaDefinition.baseModuleId);

  return {
    activeModuleKeys,
    table: compilePhiCmsActiveRouteTable({
      catalog,
      area: cmsArea,
      activeModuleIds: activeModuleKeys,
      publicRoutePaths: modulesConfig.publicRoutePaths,
      landingSelection,
    }),
  };
});

async function resolvePhiRegistryPresetPageBinding({
  runtime,
  runtimeModuleCatalog,
  area,
  pageKey,
}: {
  runtime: PhiBlockRuntime;
  runtimeModuleCatalog: PhiRuntimeModuleCatalog;
  area: PhiDeveloperBuilderArea;
  pageKey: string;
}) {
  const { activeModuleKeys, table } = await resolvePhiBuilderAreaRouteTable(
    runtime,
    area,
    runtimeModuleCatalog,
  );
  const binding = isPhiCmsInstanceId(pageKey)
    ? resolvePhiCmsRoutePresetByPageId(table, pageKey)
    : null;
  return binding ? { binding, activeModuleKeys } : null;
}

/**
 * Whether the Page the Builder is on is the Area's root as a route preset answers it -- a landing, drawn
 * without the Shell (SHELL.md "Where the Shell is not drawn"). A root the Builder constructs is a Site
 * Page and is told on the Client (`isPhiBuilderConstructedRootPage`).
 */
export async function resolvePhiBuilderPageIsPresetAreaRoot(
  runtime: PhiBlockRuntime,
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  runtimeModuleCatalog: PhiRuntimeModuleCatalog,
): Promise<boolean> {
  const { table } = await resolvePhiBuilderAreaRouteTable(runtime, area, runtimeModuleCatalog);
  const root = resolvePhiCmsRoutePreset(table, "/")?.descriptor;
  return root != null
    && createPhiPresetCmsPageId({ ownerModuleId: root.ownerModuleId, presetKey: root.presetKey }) === pageKey;
}

/**
 * The record a route preset's Page is about, for the Page the Builder is on: `null` for a Page that is no
 * route preset or whose route names none.
 */
export async function resolvePhiBuilderPagePresetRecord(
  runtime: PhiBlockRuntime,
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  runtimeModuleCatalog: PhiRuntimeModuleCatalog,
): Promise<PhiCmsPageRecordDescriptor | null> {
  const resolution = await resolvePhiRegistryPresetPageBinding({ runtime, runtimeModuleCatalog, area, pageKey });
  return resolution?.binding.descriptor.pageRecord ?? null;
}

/**
 * A preset Page the Site has stored nothing for, as the Builder edits it: the preset's tree with the
 * current content of every node somebody wrote content for (phis-server CONTENT.md).
 */
async function buildPhiRegistryPresetPageTree({
  runtime,
  runtimeModuleCatalog,
  binding,
  activeModuleKeys,
  path,
}: {
  runtime: PhiBlockRuntime;
  runtimeModuleCatalog: PhiRuntimeModuleCatalog;
  binding: PhiCmsRoutePresetBinding;
  activeModuleKeys: ReadonlySet<PhiRuntimeModuleId>;
  path: string;
}) {
  return applyPhiPresetTreeCurrentContent(await instantiatePhiCmsRoutePreset({
    binding,
    catalog: resolvePhiCmsDescriptorCatalog(runtimeModuleCatalog),
    activeModuleIds: activeModuleKeys,
    siteId: runtime.site.id,
    path,
    runtime,
    loadModuleMedia: createPhiModuleMediaLoader(runtime.site.key),
    renderMode: "editor",
  }), {
    runtimeModuleCatalog,
    siteKey: runtime.site.key,
    cookieHeader: (await cookies()).toString(),
  });
}

function resolvePresetFetchPath(area: PhiDeveloperBuilderArea, storagePath: string) {
  if (area === "public") {
    return storagePath;
  }
  return storagePath === "/" ? `/${area}` : `/${area}${storagePath}`;
}

/**
 * Where a Page in the Builder's tree is stored, for a key that named no route preset.
 *
 * Both callers prefer the preset binding and only fall here when there is none, which used to read as
 * "then it is a Page the Site made" -- so the catalog was built from the persisted Pages alone. A
 * Module's own nested route puts a node in the tree that is neither: `/error/401` and its siblings make
 * an `error` folder, `{ key, title, children }` with no `sourcePreset`, and no binding answers for it.
 * Opening it asked for a storage path the persisted catalog could not know, and the Builder refused
 * the Page catalog it had drawn itself.
 *
 * The presets belong in the catalog for the same reason the folder is in the tree: they are what put
 * it there. A preset Page cannot shadow anything by being here, because a binding is preferred above.
 */
/*
 * Positional and primitive, so React's `cache` sees the same question twice: it compares arguments by
 * identity, and an options object built at each call site made every call a miss.
 */
const resolvePhiBuilderPageStoragePath = cache(async function resolvePhiBuilderPageStoragePath(
  apiBaseUrl: string,
  internalToken: string,
  siteKey: string,
  locale: string,
  cookieHeader: string,
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  runtimeModuleCatalog: PhiRuntimeModuleCatalog,
) {
  const persistedPages = await getSiteCmsPageCatalog({
    apiBaseUrl,
    internalToken,
    siteKey,
    area: resolvePhiBuilderAreaAsCmsArea(area),
    locale,
    cookieHeader,
  });
  const catalog = resolvePhiBuilderActivePageCatalog(
    area,
    buildPhiBuilderModulePresetPagesByArea(runtimeModuleCatalog),
    null,
    { [area]: persistedPages },
  );
  return resolvePhiBuilderCmsStoragePathForCatalog(area, pageKey, catalog);
});

/**
 * What the Site stores about one Page: the open draft, else what is published (read only where there is
 * no draft), else nothing. One read per request for the drafts and the meta, which used to fetch it
 * twice -- and, through `cache` keyed on fresh objects, could have read two revisions of it.
 *
 * The preset identity travels as two strings for the same reason the rest is positional: `cache`
 * compares by identity, and an object would never match.
 */
const loadPhiBuilderPageSource = cache(async function loadPhiBuilderPageSource(
  apiBaseUrl: string,
  internalToken: string,
  siteKey: string,
  locale: string,
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  storagePath: string,
  fetchPath: string,
  sourcePresetOwnerModuleId: PhiRuntimeModuleId | null,
  sourcePresetKey: string | null,
) {
  const cookieHeader = (await cookies()).toString();
  const sourcePreset = sourcePresetOwnerModuleId && sourcePresetKey
    ? { ownerModuleId: sourcePresetOwnerModuleId, presetKey: sourcePresetKey }
    : null;
  const draftPage = await getCurrentCmsPageDraft({
    apiBaseUrl,
    internalToken,
    siteKey,
    area,
    path: storagePath,
    locale,
    cookieHeader,
    sourcePreset,
  }).catch((error) => {
    throw new Error(
      `Failed to resolve builder draft page for area "${area}" page "${pageKey}" at "${storagePath}".`,
      { cause: error },
    );
  });
  if (draftPage?.page) {
    return { draftPage, resolvedPage: null };
  }
  const resolvedPage = await getResolvedCmsPage({
    apiBaseUrl,
    internalToken,
    siteKey,
    path: fetchPath,
    locale,
    cookieHeader,
    sourcePreset,
    // What is published, as the base of the next draft: with the current content in each bound field.
    stage: "current",
  }).catch((error) => {
    throw new Error(
      `Failed to resolve builder page for area "${area}" page "${pageKey}" at "${fetchPath}".`,
      { cause: error },
    );
  });
  return { draftPage, resolvedPage };
});

const buildPageDraftsForScope = cache(async function buildPageDraftsForScope(
  runtime: PhiBlockRuntime,
  siteKey: string,
  locale: string,
  apiBaseUrl: string,
  internalToken: string,
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  runtimeModuleCatalog: PhiRuntimeModuleCatalog,
): Promise<
  Partial<Record<string, Record<string, PhiDeveloperBuilderRegionDraft> | null>>
> {
  const presetResolution = await resolvePhiRegistryPresetPageBinding({
    runtime,
    runtimeModuleCatalog,
    area,
    pageKey,
  });
  const presetBinding = presetResolution?.binding ?? null;
  const cookieHeader = (await cookies()).toString();
  const storagePath = presetBinding?.descriptor.path ??
    await resolvePhiBuilderPageStoragePath(
      apiBaseUrl,
      internalToken,
      siteKey,
      locale,
      cookieHeader,
      area,
      pageKey,
      runtimeModuleCatalog,
    );
  const fetchPath = resolvePresetFetchPath(area, storagePath);
  const { draftPage, resolvedPage } = await loadPhiBuilderPageSource(
    apiBaseUrl,
    internalToken,
    siteKey,
    locale,
    area,
    pageKey,
    storagePath,
    fetchPath,
    presetBinding?.descriptor.ownerModuleId ?? null,
    presetBinding?.descriptor.presetKey ?? null,
  );

  if (draftPage?.page) {
    const drafts = await buildPhiProjectedBuilderRegionDrafts(
      runtime,
      draftPage.page,
      area,
      pageKey,
      PHI_BUILDER_PAGE_REGION_KEYS,
    );
    return {
      [pageKey]: drafts,
    };
  }

  if (resolvedPage?.page) {
    const drafts = await buildPhiProjectedBuilderRegionDrafts(
      runtime,
      resolvedPage.page,
      area,
      pageKey,
      PHI_BUILDER_PAGE_REGION_KEYS,
    );
    return {
      [pageKey]: drafts,
    };
  }

  const presetTree = presetResolution
    ? await buildPhiRegistryPresetPageTree({
        runtime,
        runtimeModuleCatalog,
        binding: presetResolution.binding,
        activeModuleKeys: presetResolution.activeModuleKeys,
        path: fetchPath,
      })
    : null;

  if (!presetTree) {
    return {
      [pageKey]: null,
    };
  }

  return {
    [pageKey]: await buildPhiProjectedBuilderRegionDrafts(
      runtime,
      presetTree,
      area,
      pageKey,
      PHI_BUILDER_PAGE_REGION_KEYS,
    ),
  };
});

export const buildPhiBuilderPagesDraftsByScope = cache(async function buildPhiBuilderPagesDraftsByScope(
  runtime: PhiBlockRuntime,
  runtimeModuleCatalog: PhiRuntimeModuleCatalog,
): Promise<PhiBuilderPageDraftsMapByScope> {
  const { area, pageKey } = await resolvePhiBuilderCurrentPageScope(runtime, runtimeModuleCatalog);

  return {
    [area]: await buildPageDraftsForScope(
      runtime,
      runtime.site.key,
      runtime.locale.current,
      readPhiServerApiCredentials().apiBaseUrl,
      readPhiServerApiCredentials().internalToken,
      area,
      pageKey,
      runtimeModuleCatalog,
    ),
  };
});

export async function resolvePhiBuilderCurrentPageScope(
  runtime: PhiBlockRuntime,
  runtimeModuleCatalog: PhiRuntimeModuleCatalog,
) {
  const searchParams = runtime.request?.searchParams ?? {};
  const area =
    normalizePhiBuilderAreaSearchParam(searchParams[PHI_BUILDER_AREA_SEARCH_PARAM]) ??
    "public";
  const requestedPageKey = normalizePhiBuilderPageSearchParam(
    searchParams[PHI_BUILDER_PAGE_SEARCH_PARAM],
  );
  const { table } = await resolvePhiBuilderAreaRouteTable(runtime, area, runtimeModuleCatalog);
  /*
   * A Module Page this Area does not serve is a stale address, not a request to be honoured.
   *
   * The Page key travels in the URL, so it outlives the state that produced it -- a landing chosen and
   * then changed, a Module switched off, a bookmark from last week. Answering with it anyway means
   * resolving a Page that is not in the table, which throws several layers further down where the
   * message can only describe the wreck. Falling back is the same answer the Client's own
   * normalisation gives: open what this Area actually serves.
   *
   * Only Preset keys are checked. A Site Page has no entry here by nature -- it is addressed by path
   * through the persisted catalog -- so its key passes as it always did.
   */
  if (requestedPageKey && (!isPhiCmsInstanceId(requestedPageKey) || table.byPageId.has(requestedPageKey))) {
    return { area, pageKey: requestedPageKey };
  }

  // The Area root if one answers, otherwise the first Page there is: the Builder opens on something.
  const rootDescriptor = resolvePhiCmsRoutePreset(table, "/")?.descriptor;
  const pageKey = (rootDescriptor
    ? createPhiPresetCmsPageId({
      ownerModuleId: rootDescriptor.ownerModuleId,
      presetKey: rootDescriptor.presetKey,
    })
    : table.byPageId.keys().next().value) ?? "";

  return { area, pageKey };
}

export const buildPhiBuilderCurrentPageDrafts = cache(async function buildPhiBuilderCurrentPageDrafts(
  runtime: PhiBlockRuntime,
  runtimeModuleCatalog: PhiRuntimeModuleCatalog,
): Promise<PhiBuilderCurrentPageDrafts> {
  const { area, pageKey } = await resolvePhiBuilderCurrentPageScope(runtime, runtimeModuleCatalog);
  const draftsByPage = await buildPageDraftsForScope(
    runtime,
    runtime.site.key,
    runtime.locale.current,
    readPhiServerApiCredentials().apiBaseUrl,
    readPhiServerApiCredentials().internalToken,
    area,
    pageKey,
    runtimeModuleCatalog,
  );

  return {
    area,
    pageKey,
    drafts: draftsByPage[pageKey] ?? {},
  };
});

async function buildPageMetaForScope(
  runtime: PhiBlockRuntime,
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  runtimeModuleCatalog: PhiRuntimeModuleCatalog,
): Promise<PhiBuilderPageMeta> {
  const presetResolution = await resolvePhiRegistryPresetPageBinding({
    runtime,
    runtimeModuleCatalog,
    area,
    pageKey,
  });
  const presetBinding = presetResolution?.binding ?? null;
  const cookieHeader = (await cookies()).toString();
  const storagePath = presetBinding?.descriptor.path ??
    await resolvePhiBuilderPageStoragePath(
      readPhiServerApiCredentials().apiBaseUrl,
      readPhiServerApiCredentials().internalToken,
      runtime.site.key,
      runtime.locale.current,
      cookieHeader,
      area,
      pageKey,
      runtimeModuleCatalog,
    );
  const fetchPath = resolvePresetFetchPath(area, storagePath);
  const { draftPage, resolvedPage } = await loadPhiBuilderPageSource(
    readPhiServerApiCredentials().apiBaseUrl,
    readPhiServerApiCredentials().internalToken,
    runtime.site.key,
    runtime.locale.current,
    area,
    pageKey,
    storagePath,
    fetchPath,
    presetBinding?.descriptor.ownerModuleId ?? null,
    presetBinding?.descriptor.presetKey ?? null,
  );

  if (draftPage?.page?.pageMeta) {
    return {
      title: draftPage.page.pageMeta.title?.value ?? null,
      description: draftPage.page.pageMeta.description?.value ?? null,
      isDeleted: draftPage.page.page.status === PhiCmsStatus.Deleted,
      index: readPageIndexFlag(draftPage.page.page.flags),
      controllerSettings: draftPage.page.controllerSettings ?? [],
      shareImage: readPageShareImage(draftPage.page.page),
    };
  }

  if (draftPage?.page) {
    return {
      title: null,
      description: null,
      isDeleted: draftPage.page.page.status === PhiCmsStatus.Deleted,
      index: readPageIndexFlag(draftPage.page.page.flags),
      controllerSettings: draftPage.page.controllerSettings ?? [],
      shareImage: readPageShareImage(draftPage.page.page),
    };
  }

  if (resolvedPage?.page?.pageMeta) {
    return {
      title: resolvedPage.page.pageMeta.title?.value ?? null,
      description: resolvedPage.page.pageMeta.description?.value ?? null,
      isDeleted: resolvedPage.page.page.status === PhiCmsStatus.Deleted,
      index: readPageIndexFlag(resolvedPage.page.page.flags),
      controllerSettings: resolvedPage.page.controllerSettings ?? [],
      shareImage: readPageShareImage(resolvedPage.page.page),
    };
  }

  const presetTree = presetResolution
    ? await buildPhiRegistryPresetPageTree({
        runtime,
        runtimeModuleCatalog,
        binding: presetResolution.binding,
        activeModuleKeys: presetResolution.activeModuleKeys,
        path: fetchPath,
      })
    : null;

  /*
   * The route's default, which is what a Page that was never saved is. `presetTree` carries it on the
   * Page the compiler seeded, so it is read from there rather than from the descriptor again -- one
   * answer, arrived at once.
   */
  const presetIndex = presetTree
    ? readPageIndexFlag(presetTree.page.flags)
    : readPageIndexFlag(0);

  /*
   * A stored Page without titles answers for its Controllers all the same: the chain above returns at
   * the first source that holds titles, and a resolved Page without them still holds the tree.
   */
  const controllerSettings = resolvedPage?.page?.controllerSettings ?? presetTree?.controllerSettings ?? [];
  const shareImage = readPageShareImage(resolvedPage?.page?.page ?? presetTree?.page);
  if (!presetTree?.pageMeta) {
    return { title: null, description: null, index: presetIndex, controllerSettings, shareImage };
  }

  return {
    title: presetTree.pageMeta.title?.value ?? null,
    description: presetTree.pageMeta.description?.value ?? null,
    index: presetIndex,
    controllerSettings,
    shareImage,
  };
}

function readPageShareImage(page: { layoutConfig?: Record<string, unknown> | null } | null | undefined) {
  return readPhiShareImage(page?.layoutConfig?.[PHI_PAGE_SHARE_IMAGE_CONFIG_KEY]);
}

function readPageIndexFlag(flags: number | null | undefined) {
  return !hasPhiFlag(flags, PhiCmsFlags.NoIndex);
}

export const buildPhiBuilderPageMetaForScope = cache(async function buildPhiBuilderPageMetaForScope(
  runtime: PhiBlockRuntime,
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  runtimeModuleCatalog: PhiRuntimeModuleCatalog,
): Promise<PhiBuilderPageMeta> {
  return buildPageMetaForScope(runtime, area, pageKey, runtimeModuleCatalog);
});
