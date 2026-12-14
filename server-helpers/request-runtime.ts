import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

import { cache } from "react";

import type { PhiBlockRuntime } from "../types";
import type {
  PhiCmsActiveRouteTable,
  PhiCmsCompiledDescriptorCatalog,
  PhiRuntimeModuleId,
} from "../types/cms-module-descriptors";
import type { PhiCmsAreaKey } from "../constants/cms-areas";

type PhiRequestRuntimeStore = {
  runtime: PhiBlockRuntime | null;
  /**
   * The cookies of the request this store answers, as its resolution was given them (`cookieHeader`);
   * empty for a question asked on nobody's behalf. Only a `viewer` record Provider is handed them
   * (`record-source.ts`), and they stay here, on the server: never in `runtime`, which reaches the browser.
   *
   * Taken from the resolution and never from `cookies()` (owner, 2026-12-13): a search-index run that a
   * staff request happened to start would otherwise read viewer records with that person's session and
   * index what only they may see.
   */
  viewerCookieHeader: string;
  navigationByArea: Map<PhiCmsAreaKey, {
    catalog: PhiCmsCompiledDescriptorCatalog;
    activeModuleIds: ReadonlySet<PhiRuntimeModuleId>;
    /** What the Area answers and where: every link to a Module Page is read off this, never the catalog. */
    routeTable: PhiCmsActiveRouteTable;
  }>;
  /**
   * The Areas in `navigationByArea` that a Builder preview prepared beside the one being served
   * (`setPhiRequestPreviewNavigationContext`). Kept apart so a preview can never replace what the
   * request itself set up.
   */
  previewAreas: Set<PhiCmsAreaKey>;
};

function createPhiRequestRuntimeStore(): PhiRequestRuntimeStore {
  return {
    runtime: null,
    viewerCookieHeader: "",
    navigationByArea: new Map(),
    previewAreas: new Set(),
  };
}

const getPhiRscRequestRuntimeStore = cache(createPhiRequestRuntimeStore);

/**
 * Route handlers run outside the React render, where `React.cache` provides no request scope — a
 * store written there is invisible to the next read. This AsyncLocalStorage scope is the counterpart
 * for that context: `runWithPhiRequestRuntime` wraps the unit of work, and every store access inside
 * it resolves here first, falling back to the RSC-scoped store during component rendering.
 */
const phiRequestRuntimeScope = new AsyncLocalStorage<PhiRequestRuntimeStore>();

function getPhiRequestRuntimeStore(): PhiRequestRuntimeStore {
  return phiRequestRuntimeScope.getStore() ?? getPhiRscRequestRuntimeStore();
}

export function runWithPhiRequestRuntime<T>(runtime: PhiBlockRuntime, work: () => T): T {
  const store = createPhiRequestRuntimeStore();
  store.runtime = runtime;
  return phiRequestRuntimeScope.run(store, work);
}

/**
 * A request scope for a Server Action, which renders nothing until it has returned.
 *
 * An Action's body runs outside the React render, so the RSC-scoped store gives it a fresh object on
 * every read; this scope holds one store for the body instead. What the body then returns is rendered by
 * Next afterwards, outside the scope -- `capturePhiRequestRuntimeStore` and `restorePhiRequestRuntimeStore`
 * carry what the body learned into that render.
 */
export function runInPhiRequestScope<T>(work: () => T): T {
  return phiRequestRuntimeScope.run(createPhiRequestRuntimeStore(), work);
}

export type PhiCapturedRequestRuntime = Readonly<PhiRequestRuntimeStore>;

export function capturePhiRequestRuntimeStore(): PhiCapturedRequestRuntime {
  const store = getPhiRequestRuntimeStore();
  return {
    runtime: store.runtime,
    viewerCookieHeader: store.viewerCookieHeader,
    navigationByArea: new Map(store.navigationByArea),
    previewAreas: new Set(store.previewAreas),
  };
}

export function restorePhiRequestRuntimeStore(captured: PhiCapturedRequestRuntime) {
  const store = getPhiRequestRuntimeStore();
  store.runtime = captured.runtime;
  store.viewerCookieHeader = captured.viewerCookieHeader;
  for (const [area, context] of captured.navigationByArea) {
    store.navigationByArea.set(area, context);
  }
  for (const area of captured.previewAreas) {
    store.previewAreas.add(area);
  }
}

export function setPhiRequestRuntime(runtime: PhiBlockRuntime) {
  const store = getPhiRequestRuntimeStore();
  store.runtime = runtime;
  return runtime;
}

/**
 * The cookies the request resolution was given, kept for the `viewer` record Providers this request asks.
 *
 * Set where the render's runtime is set, and inside the lookup's own scope for a lookup; a store nobody
 * set holds none, which reads every `viewer` record as missing.
 */
export function setPhiRequestViewerCookieHeader(cookieHeader: string) {
  getPhiRequestRuntimeStore().viewerCookieHeader = cookieHeader;
}

export function readPhiRequestViewerCookieHeader() {
  return getPhiRequestRuntimeStore().viewerCookieHeader;
}

export function setPhiRequestNavigationContext(
  area: PhiCmsAreaKey,
  catalog: PhiCmsCompiledDescriptorCatalog,
  activeModuleIds: ReadonlySet<PhiRuntimeModuleId>,
  routeTable: PhiCmsActiveRouteTable,
) {
  const store = getPhiRequestRuntimeStore();
  const context = { catalog, activeModuleIds, routeTable };
  store.navigationByArea.set(area, context);
  store.previewAreas.delete(area);
  return context;
}

/**
 * A second Area's navigation context, for the Builder's Preview tab and nothing else.
 *
 * One Area is prepared per request -- the one being served -- and every page request keeps it that way.
 * The Builder's Shells and Pages workspaces render, in their Preview tab, another Area's structure as
 * its visitors see it, and the navigation, search and locale Widgets there ask for that Area's context
 * like on the live Area. `preparePhiBuilderPreviewRuntime` (`plugins/runtime-modules/builder/
 * preview-runtime.server.ts`) is the one caller: it sets it while the Preview tab renders, never for the
 * rest of a Builder view and never on any other page. It cannot replace the context of the Area the
 * request serves: the Builder keeps its own navigation, whatever Area it previews.
 */
export function setPhiRequestPreviewNavigationContext(
  area: PhiCmsAreaKey,
  catalog: PhiCmsCompiledDescriptorCatalog,
  activeModuleIds: ReadonlySet<PhiRuntimeModuleId>,
  routeTable: PhiCmsActiveRouteTable,
) {
  const store = getPhiRequestRuntimeStore();
  if (store.navigationByArea.has(area) && !store.previewAreas.has(area)) {
    throw new Error(
      `Area "${area}" is the Area this request serves; a Builder preview cannot replace its navigation context.`,
    );
  }
  const context = { catalog, activeModuleIds, routeTable };
  store.navigationByArea.set(area, context);
  store.previewAreas.add(area);
  return context;
}

export function getPhiRequestNavigationContext(area: PhiCmsAreaKey) {
  const context = maybeGetPhiRequestNavigationContext(area);
  if (!context) {
    throw new Error(`Missing Phi request navigation context for Area "${area}".`);
  }
  return context;
}

/**
 * The same, for an Area this request may not have set up.
 *
 * One Area is prepared per request -- the one being served -- so asking about another is a legitimate
 * question with no answer here rather than a mistake. A link that points into another Area is the case:
 * the compiled catalogue is the same object for every Area, but which Modules answer in one is that
 * Area's own fact, and this request never read it.
 */
export function maybeGetPhiRequestNavigationContext(area: PhiCmsAreaKey) {
  return getPhiRequestRuntimeStore().navigationByArea.get(area) ?? null;
}

export function maybeGetPhiRequestRuntime() {
  return getPhiRequestRuntimeStore().runtime;
}

export function getPhiRequestRuntime() {
  const runtime = maybeGetPhiRequestRuntime();

  if (!runtime) {
    throw new Error(
      "Missing phi request runtime. Resolve and set it in app/[root]/layout.tsx or PhiCmsRootLayout before using shared server helpers.",
    );
  }

  return runtime;
}
