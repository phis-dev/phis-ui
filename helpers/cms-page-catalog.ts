import {
  PHI_BUILDER_AREA_KEYS,
  resolvePhiBuilderAreaAsCmsArea,
  type PhiBuilderAreaKey,
} from "../constants/cms-areas";
import type { PhiCmsPresetSource } from "../types/cms-module-descriptors";
import type { PhiRuntimeDataProviderKey } from "../types/runtime-data-provider";
import {
  createPhiPageReference,
  readPhiPageReference,
  type PhiPageReference,
} from "../types/references";

export type PhiPresetPageNode = {
  key: string;
  title: string;
  /** The record Provider of the record this Page is about, where its route names one. */
  pageRecord?: { providerKey: PhiRuntimeDataProviderKey };
  /** The address the Page answers on, including the package namespace outside Public. */
  storagePath?: string;
  /**
   * Where the Page sits in the Builder's tree: its address without the package namespace.
   *
   * The namespace is an addressing device rather than structure a person authored, so the tree and the
   * picker leave it out; `storagePath` keeps it, because that is what a fetch has to ask for.
   */
  catalogPath?: string;
  sourcePreset?: PhiCmsPresetSource;
  /**
   * The `PhiCmsFlags` the route says a Page of it starts out with.
   *
   * Carried on the catalog node because the Builder saves Pages it is not looking at -- a draft is
   * allocated for a Page by key, from a scope the workspace never opened, and the meta draft that
   * would otherwise answer does not exist yet. Without it that save writes the resting state of a
   * Page nobody stated, which for a sign-in Page means quietly putting it back in the index.
   */
  defaultPageFlags?: number;
  /** That the Module offers this Page as the Area's landing, rather than merely declaring `/`. */
  landingPage?: true;
  pageScopeId?: number;
  reference?: PhiPageReference;
  tombstoned?: boolean;
  /** A stored Page with an open Working Draft. */
  hasWorkingDraft?: boolean;
  /**
   * The address a rename moves the Page to once it is published, or absent while there is none.
   *
   * Until then the Page still answers on its current address, so every place that shows that address shows
   * this beside it (`formatPhiBuilderPagePathWithPending`): an author who renamed a Page and saw the old path
   * in the picker could only conclude the rename had been lost.
   */
  pendingPath?: string | null;
  pathLocked?: boolean;
  pathOwnershipReason?: string;
  /**
   * A route that answers a family of Pages, by its parameters' names in path order: `slug` for
   * `/blog/:slug`, `l1`, `l2` for `/categories/:l1/:l2`. Absent on a route without parameters. Every
   * entry of a list answers on it, so it is shown as their kind ("Slug") rather than as one Page, and
   * nothing links to it -- a link names one entry. It stands beneath the Page that lies above it only by
   * parameters where there is one (`helpers/cms-preset-page-tree.ts`); a parameter segment is never a
   * folder.
   */
  routeParameters?: readonly string[];
  children?: PhiPresetPageNode[];
};

/** A Page's address as the Builder shows it: the current one, and where a pending rename moves it. */
export function formatPhiBuilderPagePathWithPending(path: string, pendingPath: string | null | undefined) {
  return pendingPath && pendingPath !== path ? `${path} → ${pendingPath}` : path;
}

export type PhiBuilderModulePresetPagesByArea = Record<
  PhiBuilderPageCatalogArea,
  PhiPresetPageNode[]
>;

export function createEmptyPhiBuilderModulePresetPagesByArea(): PhiBuilderModulePresetPagesByArea {
  return PHI_BUILDER_AREA_KEYS.reduce<PhiBuilderModulePresetPagesByArea>(
    (current, area) => ({ ...current, [area]: [] }),
    {} as PhiBuilderModulePresetPagesByArea,
  );
}

export type PhiBuilderPageCatalogArea = PhiBuilderAreaKey;

function findPagePathSegments(
  pages: PhiPresetPageNode[],
  targetKey: string,
  prefix: string[] = [],
): string[] | null {
  for (const page of pages) {
    const currentPath = [...prefix, page.key];
    if (page.key === targetKey) {
      return currentPath;
    }

    const childPath = page.children
      ? findPagePathSegments(page.children, targetKey, currentPath)
      : null;
    if (childPath) {
      return childPath;
    }
  }

  return null;
}

/**
 * Every node's path, indexed by key, once per catalog array.
 *
 * The catalog's own walkers asked `findPhiPageNodePath` for every node they visited, each call a walk
 * of the whole tree with a copy of the array: the Builder's page list, its storage paths and its
 * navigation targets were quadratic in the number of Pages. The index is held on the array it was
 * built from, so a catalog that is handed around is walked once.
 */
const pageNodePathIndex = new WeakMap<readonly PhiPresetPageNode[], Map<string, PhiPresetPageNode[]>>();

function readPhiPageNodePath(pages: readonly PhiPresetPageNode[], targetKey: string): PhiPresetPageNode[] | null {
  let index = pageNodePathIndex.get(pages);
  if (!index) {
    index = new Map();
    const collect = (nodes: readonly PhiPresetPageNode[], prefix: PhiPresetPageNode[]) => {
      for (const node of nodes) {
        const path = [...prefix, node];
        if (!index!.has(node.key)) {
          index!.set(node.key, path);
        }
        if (node.children) {
          collect(node.children, path);
        }
      }
    };
    collect(pages, []);
    pageNodePathIndex.set(pages, index);
  }
  return index.get(targetKey) ?? null;
}

export function findPhiPageNodePath(
  pages: PhiPresetPageNode[],
  targetKey: string,
  prefix: PhiPresetPageNode[] = [],
): PhiPresetPageNode[] | null {
  for (const page of pages) {
    const currentPath = [...prefix, page];
    if (page.key === targetKey) {
      return currentPath;
    }

    const childPath = page.children
      ? findPhiPageNodePath(page.children, targetKey, currentPath)
      : null;
    if (childPath) {
      return childPath;
    }
  }

  return null;
}

function collectPageKeys(
  pages: PhiPresetPageNode[],
  keys = new Set<string>(),
) {
  for (const page of pages) {
    keys.add(page.key);
    if (page.children) {
      collectPageKeys(page.children, keys);
    }
  }

  return keys;
}

function mergePhiBuilderPageCatalogNodes(
  presetPages: PhiPresetPageNode[],
  customPages: PhiPresetPageNode[] | null | undefined,
) {
  if (!customPages?.length) {
    return presetPages;
  }

  const existingKeys = collectPageKeys(presetPages);
  const nextCustomPages = customPages.filter((page) => !existingKeys.has(page.key));

  return nextCustomPages.length > 0 ? [...presetPages, ...nextCustomPages] : presetPages;
}

function resolvePagePath(
  area: PhiBuilderPageCatalogArea,
  pageKey: string,
  pages: readonly PhiPresetPageNode[],
) {
  const pathSegments = findPagePathSegments([...pages], pageKey) ?? [pageKey];
  return `/${area}/${pathSegments.join("/")}`;
}

/** The first node in the tree that is a Page rather than a folder holding Pages. */
function findFirstPhiBuilderPageNodeKey(pages: readonly PhiPresetPageNode[]): string | null {
  for (const node of pages) {
    if (node.storagePath) {
      return node.key;
    }
    const childKey = node.children ? findFirstPhiBuilderPageNodeKey(node.children) : null;
    if (childKey) {
      return childKey;
    }
  }
  return null;
}

/**
 * The Page a requested key stands for, or `null` where the catalog knows no such key.
 *
 * A folder is no Page: `/shop/p/:slug` made the folders `shop` and `p`, and a workspace opened on one drew
 * a Page with empty Regions. A folder's key -- from the picker of old, or an address somebody kept -- stands
 * for the first Page inside it.
 */
export function resolvePhiBuilderRequestedPageKey(
  requestedPageKey: string | null | undefined,
  pages: readonly PhiPresetPageNode[],
) {
  const normalizedPageKey = requestedPageKey?.trim() ?? "";
  const requested = normalizedPageKey ? readPhiPageNodePath(pages, normalizedPageKey)?.at(-1) : null;
  if (!requested) return null;
  if (requested.storagePath) return normalizedPageKey;
  return requested.children ? findFirstPhiBuilderPageNodeKey(requested.children) : null;
}

export function resolvePhiBuilderActivePageKey(
  requestedPageKey: string | null | undefined,
  pages: readonly PhiPresetPageNode[],
) {
  const requested = resolvePhiBuilderRequestedPageKey(requestedPageKey, pages);
  if (requested) {
    return requested;
  }

  /*
   * Not `pages[0]`: since a Module's routes live under its package, the first root node is the folder
   * `phis` rather than a Page, and selecting a folder leaves the workspace with nothing to show.
   */
  return findFirstPhiBuilderPageNodeKey(pages);
}

export function resolvePhiBuilderPagePresetSource(
  pageKey: string,
  pages: readonly PhiPresetPageNode[],
) {
  return readPhiPageNodePath(pages, pageKey)?.at(-1)?.sourcePreset ?? null;
}

export function resolvePhiBuilderPageDefaultFlags(
  pageKey: string,
  pages: readonly PhiPresetPageNode[],
) {
  return readPhiPageNodePath(pages, pageKey)?.at(-1)?.defaultPageFlags ?? 0;
}

export function normalizePhiBuilderCmsCatalogPath(value: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "/") {
    return "/";
  }

  const withoutLeading = trimmed.replace(/^\/+/, "");
  const withoutTrailing = withoutLeading.replace(/\/+$/, "");
  return withoutTrailing ? `/${withoutTrailing}` : "/";
}

function titleizePathSegment(value: string) {
  return value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ") || "Page";
}

function collectPresetStoragePaths(
  area: PhiBuilderPageCatalogArea,
  pages: readonly PhiPresetPageNode[],
) {
  const storagePaths = new Set<string>();
  const visit = (nodes: PhiPresetPageNode[]) => {
    for (const node of nodes) {
      storagePaths.add(normalizePhiBuilderCmsCatalogPath(
        resolvePhiBuilderCmsStoragePathForCatalog(area, node.key, pages),
      ));
      if (node.children) {
        visit(node.children);
      }
    }
  };

  visit([...pages]);
  return storagePaths;
}

export function resolvePhiBuilderCmsStoragePathForCatalog(
  area: PhiBuilderPageCatalogArea,
  pageKey: string,
  pages: readonly PhiPresetPageNode[],
) {
  const node = readPhiPageNodePath(pages, pageKey)?.at(-1);
  if (!node) {
    throw new Error(`Page "${area}:${pageKey}" is not present in the active Builder Page catalog.`);
  }
  if (node?.storagePath) {
    return normalizePhiBuilderCmsCatalogPath(node.storagePath);
  }
  const rawPath = resolvePagePath(area, pageKey, pages);

  return rawPath.replace(new RegExp(`^/${area}(?=/|$)`), "") || "/";
}

/**
 * The same path, for a caller that is asking whether the Page is on offer at all.
 *
 * The resolving sibling below is right where a Page is known to exist and a missing one is a broken
 * catalog. It is wrong where absence is an ordinary answer: the Area root is deliberately kept out of
 * the Builder's Page list while it forwards, and a Builder standing on it is a normal state rather
 * than a fault. Asking the throwing function that question took the Page Select down with it.
 */
export function findPhiBuilderCatalogPathForCatalog(
  area: PhiBuilderPageCatalogArea,
  pageKey: string,
  pages: readonly PhiPresetPageNode[],
) {
  return readPhiPageNodePath(pages, pageKey)
    ? resolvePhiBuilderCatalogPathForCatalog(area, pageKey, pages)
    : null;
}

/** Where the Builder shows a Page, which is what its picker offers and its path signal carries. */
export function resolvePhiBuilderCatalogPathForCatalog(
  area: PhiBuilderPageCatalogArea,
  pageKey: string,
  pages: readonly PhiPresetPageNode[],
) {
  const node = readPhiPageNodePath(pages, pageKey)?.at(-1);
  if (node?.catalogPath) {
    return normalizePhiBuilderCmsCatalogPath(node.catalogPath);
  }
  return resolvePhiBuilderCmsStoragePathForCatalog(area, pageKey, pages);
}

/**
 * The Page a runtime address names, as the Builder's key for it.
 *
 * The sibling below matches the path the Builder shows, which has the package namespace taken out.
 * A navigation target carries the address a browser asks for, namespace included, so it has to be
 * matched against the storage path or nothing outside Public would ever be found.
 */
export function findPhiBuilderPageKeyFromStoragePath(
  area: PhiBuilderPageCatalogArea,
  path: string,
  pages: readonly PhiPresetPageNode[],
): string | null {
  const normalizedPath = normalizePhiBuilderCmsCatalogPath(path);
  const visit = (nodes: readonly PhiPresetPageNode[]): string | null => {
    for (const node of nodes) {
      if (
        node.storagePath != null &&
        normalizePhiBuilderCmsCatalogPath(
          resolvePhiBuilderCmsStoragePathForCatalog(area, node.key, pages),
        ) === normalizedPath
      ) {
        return node.key;
      }
      const childKey = node.children ? visit(node.children) : null;
      if (childKey) {
        return childKey;
      }
    }
    return null;
  };

  return visit(pages);
}

/**
 * The key of the Module Page a preset identity names, wherever its path stands now.
 *
 * A Module Page is stored and addressed by `ownerModuleId` + `presetKey`, never by path: a revision scope
 * of one carries no path at all, so looking it up by path finds nothing.
 */
export function findPhiBuilderPageKeyFromPresetSource(
  source: { ownerModuleId: string; presetKey: string },
  pages: readonly PhiPresetPageNode[],
): string | null {
  for (const node of pages) {
    if (
      node.sourcePreset?.ownerModuleId === source.ownerModuleId &&
      node.sourcePreset.presetKey === source.presetKey
    ) {
      return node.key;
    }
    const childKey = node.children ? findPhiBuilderPageKeyFromPresetSource(source, node.children) : null;
    if (childKey) {
      return childKey;
    }
  }
  return null;
}

export function resolvePhiBuilderPageKeyFromCatalogPath(
  area: PhiBuilderPageCatalogArea,
  path: string,
  pages: readonly PhiPresetPageNode[],
) {
  const normalizedPath = normalizePhiBuilderCmsCatalogPath(path);
  const visit = (nodes: readonly PhiPresetPageNode[]): string | null => {
    for (const node of nodes) {
      if (
        normalizePhiBuilderCmsCatalogPath(
          resolvePhiBuilderCatalogPathForCatalog(area, node.key, pages),
        ) === normalizedPath
      ) {
        return node.key;
      }
      const childKey = node.children ? visit(node.children) : null;
      if (childKey) {
        return childKey;
      }
    }
    return null;
  };

  const presetKey = visit(pages);
  if (presetKey) {
    return presetKey;
  }

  return normalizedPath === "/" ? "/" : normalizedPath.replace(/^\/+/, "");
}

/**
 * A Site Page in the catalog tree.
 *
 * Its key is its path, because that is the identity the server stores for it -- `site_page_scopes.path`
 * -- and because a Site Page's path is renamed by the person who owns it, not reassigned underneath
 * them. A Module Page is the other case and carries a hash of its preset identity instead.
 */
function insertCatalogPath(nodes: PhiPresetPageNode[], path: string) {
  const normalizedPath = normalizePhiBuilderCmsCatalogPath(path);
  if (normalizedPath === "/") {
    const existing = nodes.find((candidate) => candidate.key === "/");
    const node = existing ?? { key: "/", title: "Home" };
    node.storagePath = "/";
    node.catalogPath = "/";
    if (!existing) {
      nodes.push(node);
    }
    return;
  }
  const segments = normalizedPath.split("/").filter(Boolean);
  let currentNodes = nodes;
  let cumulativeKey = "";

  segments.forEach((segment, index) => {
    cumulativeKey = cumulativeKey ? `${cumulativeKey}/${segment}` : segment;
    let node = currentNodes.find((candidate) => candidate.key === cumulativeKey);

    if (!node) {
      node = {
        key: cumulativeKey,
        title: titleizePathSegment(segment),
      };
      currentNodes.push(node);
      currentNodes.sort((left, right) => left.title.localeCompare(right.title));
    }

    if (index < segments.length - 1) {
      node.children = node.children ?? [];
      currentNodes = node.children;
    } else {
      node.storagePath = normalizedPath;
      node.catalogPath = normalizedPath;
    }
  });
}

export type PhiBuilderPersistedPageCatalogEntry = {
  id: number;
  reference: PhiPageReference;
  path: string | null;
  ownerModuleId?: string | null;
  presetKey?: string | null;
  publishedRevisionId?: number | null;
  workingDraftRevisionId?: number | null;
  tombstoned: boolean;
  /** Where a pending rename moves the Page when it is published (`draft_path`). */
  pendingPath?: string | null;
};

function annotatePageCatalogNode(
  nodes: PhiPresetPageNode[],
  predicate: (node: PhiPresetPageNode) => boolean,
  patch: Partial<PhiPresetPageNode>,
): boolean {
  for (const node of nodes) {
    if (predicate(node)) {
      Object.assign(node, patch);
      return true;
    }
    if (node.children && annotatePageCatalogNode(node.children, predicate, patch)) return true;
  }
  return false;
}

function clonePageCatalogNodes(nodes: PhiPresetPageNode[]): PhiPresetPageNode[] {
  return nodes.map((node) => ({
    ...node,
    children: node.children ? clonePageCatalogNodes(node.children) : undefined,
  }));
}

function mergePhiBuilderPageCatalogWithPersistedPages(
  area: PhiBuilderPageCatalogArea,
  presetPages: PhiPresetPageNode[],
  persistedPages: readonly PhiBuilderPersistedPageCatalogEntry[] | null | undefined,
  localPages?: PhiPresetPageNode[] | null,
) {
  const merged = clonePageCatalogNodes(mergePhiBuilderPageCatalogNodes(presetPages, localPages));
  const presetStoragePaths = collectPresetStoragePaths(area, presetPages);

  for (const page of persistedPages ?? []) {
    const parsedReference = readPhiPageReference(page.reference);
    if (!parsedReference || !Number.isSafeInteger(page.id) || page.id <= 0) {
      throw new Error("Persisted Page catalog entry has no valid stable Page identity.");
    }
    if (page.ownerModuleId || page.presetKey) {
      if (!page.ownerModuleId || !page.presetKey) {
        throw new Error("Module Page catalog identity is incomplete.");
      }
      annotatePageCatalogNode(
        merged,
        (node) => node.sourcePreset?.ownerModuleId === page.ownerModuleId &&
          node.sourcePreset?.presetKey === page.presetKey,
        {
          pageScopeId: page.id,
          reference: page.reference,
          tombstoned: page.tombstoned,
          hasWorkingDraft: page.workingDraftRevisionId != null,
          pathLocked: true,
          pathOwnershipReason: `Path is owned by module ${page.ownerModuleId}.`,
        },
      );
      continue;
    }
    if (!page.path) continue;
    const path = normalizePhiBuilderCmsCatalogPath(page.path);
    if (presetStoragePaths.has(path)) {
      continue;
    }
    const patch = {
      pageScopeId: page.id,
      reference: page.reference,
      tombstoned: page.tombstoned,
      hasWorkingDraft: page.workingDraftRevisionId != null,
      pendingPath: page.pendingPath ? normalizePhiBuilderCmsCatalogPath(page.pendingPath) : null,
      pathLocked: false,
    } satisfies Partial<PhiPresetPageNode>;
    if (!annotatePageCatalogNode(
      merged,
      (node) => node.storagePath != null && normalizePhiBuilderCmsCatalogPath(node.storagePath) === path,
      patch,
    )) {
      insertCatalogPath(merged, path);
      annotatePageCatalogNode(
        merged,
        (node) => node.storagePath != null && normalizePhiBuilderCmsCatalogPath(node.storagePath) === path,
        patch,
      );
    }
  }

  const annotateModuleReferences = (nodes: PhiPresetPageNode[]) => {
    for (const node of nodes) {
      if (node.sourcePreset && !node.reference) {
        node.reference = createPhiPageReference({
          kind: "module",
          ownerModuleId: node.sourcePreset.ownerModuleId,
          presetKey: node.sourcePreset.presetKey,
        });
        node.pathLocked = true;
        node.pathOwnershipReason = `Path is owned by module ${node.sourcePreset.ownerModuleId}.`;
      }
      if (node.children) annotateModuleReferences(node.children);
    }
  };
  annotateModuleReferences(merged);

  return merged;
}

/** The page catalog of one Area, with preset, local and persisted pages merged. */
export type PhiBuilderActivePageCatalog = ReturnType<typeof resolvePhiBuilderActivePageCatalog>;

export function resolvePhiBuilderActivePageCatalog(
  area: PhiBuilderPageCatalogArea,
  modulePresetPagesByArea: Partial<Record<PhiBuilderPageCatalogArea, PhiPresetPageNode[]>>,
  localPagesByArea: Partial<Record<PhiBuilderPageCatalogArea, PhiPresetPageNode[]>> | null | undefined,
  persistedPagesByArea?: Partial<
    Record<PhiBuilderPageCatalogArea, PhiBuilderPersistedPageCatalogEntry[]>
  > | null,
) {
  return mergePhiBuilderPageCatalogWithPersistedPages(
    area,
    modulePresetPagesByArea[area] ?? [],
    persistedPagesByArea?.[area],
    localPagesByArea?.[area],
  );
}

export function resolvePhiBuilderCatalogApiArea(area: PhiBuilderPageCatalogArea) {
  return resolvePhiBuilderAreaAsCmsArea(area);
}
