import { parsePhiRequestSearchParamsHeader, type PhiRequestSearchParams } from "./request-search-params";
import "server-only";

import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";

import { isPhiReservedCmsRoot } from "../helpers/cms-routing";

import type { PhiCmsSiteBridge } from "../types/cms-plugins";
import type { PhiResolvedCmsRequest } from "../types/cms-plugins";
import { resolvePhiCmsAreaMask } from "../constants/cms-areas";
import type { PhiResolvedCmsAreaPresetTree } from "../types/cms";
import { resolveCmsRootRoute } from "./cms-route";
import { buildPhiLocalCmsAreaPayload } from "./cms-area";
import { getPhiExactSiteArea } from "./cms";
import {
  hasPhiCmsAuthorizedPreviewRead,
  resolvePhiCmsReviewParams,
  resolvePhiCmsRevisionFromSearchParams,
  resolvePhiCmsThemeReviewRequestContext,
} from "./cms-review";
import {
  setPhiRequestNavigationContext,
  setPhiRequestRuntime,
  setPhiRequestViewerCookieHeader,
} from "./request-runtime";
import { buildPhiBlockRuntime, loadPhiSiteRequestContext } from "./runtime";
import { createPhiModuleMediaLoader } from "../gateway/server-module-media";
import {
  composePhiCmsActiveAreaOverlayPresets,
  resolvePhiCmsDescriptorCatalog,
} from "../plugins/runtime-modules/descriptor-compiler";
import { resolvePhiAuthUiRuntimeProjection } from "./auth-ui-provider";
import {
  readPhiCmsAreaForRequest,
  resolvePhiAreaRouteScope,
  resolvePhiCmsAreaShellSource,
} from "./cms-request";
import type { PhiCmsPresetIdentity } from "../types/cms-module-descriptors";
import {
  applyPhiBackgroundAssetProjection,
  resolvePhiBackgroundAssetProjection,
} from "../components/widgets/helpers/background-reference-resolver.server";
import {
  PHIS_ACCESS_REQUEST_ID_HEADER,
  PHIS_CLIENT_NAVIGATION_HEADER,
  PHIS_REQUEST_PATH_HEADER,
  PHIS_REQUEST_SEARCH_HEADER,
} from "../constants/http-headers";
import { rememberPhiAccessRequestId } from "./access-status";
import { isPhiStaticCmsSiteBridge } from "./static-render";

export type LoadPhiCmsRootRequestArgs = {
  root: string;
  path?: string[];
  cmsBridge: PhiCmsSiteBridge;
};

type PhiCmsRequestSearchParams = PhiRequestSearchParams;

type PhiCmsServerRequest = {
  pathname?: string;
  searchParams?: PhiCmsRequestSearchParams;
  /**
   * Whether the browser is navigating rather than asking for a document.
   *
   * Told by the proxy, because Next consumes `RSC` before a Server Component can read it
   * (`constants/http-headers.ts`). A static render never sees one and says so.
   */
  clientNavigation?: boolean;
};

function attachRuntimeRequest(
  resolvedRequest: PhiResolvedCmsRequest | null,
  request: PhiResolvedCmsRequest["runtime"]["request"],
) {
  if (!resolvedRequest || !request) {
    return resolvedRequest;
  }

  return {
    ...resolvedRequest,
    runtime: {
      ...resolvedRequest.runtime,
      request,
    },
  };
}

/** Whether the Area access guard may step aside: only where Core authorized the read (cms-review.ts). */
export function hasPhiCmsRevisionPreview(
  searchParams?: PhiCmsRequestSearchParams,
) {
  return hasPhiCmsAuthorizedPreviewRead(searchParams);
}

/*
 * A static render answers every anonymous visitor with one result, so it must not read what differs
 * between them. Its path is the route's own -- the proxy sends only requests without a query and without
 * a session there -- and the query is present and empty: a condition over it is decided, not deferred.
 */
async function loadPhiCmsServerRequest(
  cmsBridge: PhiCmsSiteBridge,
  root: string,
  path: readonly string[] | undefined,
): Promise<{
  request: PhiCmsServerRequest;
  cookieHeader: string;
}> {
  if (isPhiStaticCmsSiteBridge(cmsBridge)) {
    return {
      request: {
        pathname: `/${[root, ...(path ?? [])].join("/")}`,
        searchParams: {},
        // Only the proxy reaches this tree, and only with a document request.
        clientNavigation: false,
      },
      cookieHeader: "",
    };
  }

  const requestHeaders = await headers();
  const cookieStore = await cookies();
  rememberPhiAccessRequestId(requestHeaders.get(PHIS_ACCESS_REQUEST_ID_HEADER));

  return {
    request: {
      pathname: normalizeRequestPathname(requestHeaders.get(PHIS_REQUEST_PATH_HEADER)),
      searchParams: parsePhiRequestSearchParamsHeader(requestHeaders.get(PHIS_REQUEST_SEARCH_HEADER)),
      clientNavigation: requestHeaders.get(PHIS_CLIENT_NAVIGATION_HEADER) === "1",
    },
    cookieHeader: cookieStore.toString(),
  };
}

const loadPhiCmsRootScopeCached = cache(async function loadPhiCmsRootScopeCached(
  root: string,
  pathKey: string,
  cmsBridge: PhiCmsSiteBridge,
) {
  const bridgeRuntime = cmsBridge.runtime;

  const siteKey = bridgeRuntime?.siteKey?.trim() ?? "";
  if (!siteKey) {
    throw new Error("PhiCmsSiteBridge.runtime.siteKey is required for CMS root rendering.");
  }

  /*
   * A root the Site does not own is refused before anything is resolved. Reading it as an unprefixed
   * Public address would forward a missing `/_next/...` asset to the Site's home page, at the price of
   * a full root resolution per request; see `isPhiReservedCmsRoot`.
   */
  if (isPhiReservedCmsRoot(root)) {
    notFound();
  }

  const path = pathKey.length > 0 ? pathKey.split("\u0000") : undefined;
  const { request, cookieHeader } = await loadPhiCmsServerRequest(cmsBridge, root, path);
  const effectivePath =
    path && path.length > 0 ? path : derivePathSegmentsFromRequestPath(root, request.pathname);
  const resolvedRoute = await resolveCmsRootRoute(root, effectivePath, bridgeRuntime);
  const resolvedAreaMask = resolvePhiCmsAreaMask(resolvedRoute.area);
  const review = resolvePhiCmsReviewParams(request.searchParams);
  const descriptorCatalog = resolvePhiCmsDescriptorCatalog(cmsBridge.runtimeModuleCatalog);
  const revision = resolvePhiCmsRevisionFromSearchParams(request.searchParams);
  const loadArea = ({ sourcePreset, stage }: {
    sourcePreset: PhiCmsPresetIdentity | null;
    stage: "live" | "requested";
  }) => getPhiExactSiteArea({
    path: resolvedRoute.cmsPath,
    apiBaseUrl: bridgeRuntime?.apiBaseUrl,
    internalToken: bridgeRuntime?.internalToken,
    siteKey,
    locale: resolvedRoute.locale,
    ...(stage === "requested" ? { revision, review } : {}),
    cookieHeader,
    sourcePreset,
  });
  /*
   * The stored Area needs the route, the cookie and the review, none of which the request context
   * supplies, so its live read starts here and travels beside the context's. It is the read without an
   * identity -- the selection and the one stored structure together -- because which shell applies is
   * decided from the selection. A failure is kept for the `await` below; the empty handler only stops
   * it from being reported as unhandled when the context read fails first and that `await` is never
   * reached.
   */
  const liveAreaRead = loadArea({ sourcePreset: null, stage: "live" });
  liveAreaRead.catch(() => undefined);
  const baseRequestContext = await loadPhiSiteRequestContext(
    siteKey,
    resolvedRoute.locale,
    cookieHeader,
    bridgeRuntime?.apiBaseUrl,
    bridgeRuntime?.internalToken,
  );
  const requestContext = await resolvePhiCmsThemeReviewRequestContext({
    requestContext: baseRequestContext,
    searchParams: request.searchParams,
    cookieHeader,
  });
  const runtime = buildPhiBlockRuntime({
    requestContext,
    areaMask: resolvedAreaMask,
    request,
  });
  setPhiRequestRuntime(runtime);
  // The cookies this render was given: the Area's own Widgets may draw a `viewer` record as well.
  setPhiRequestViewerCookieHeader(cookieHeader);
  const storedArea = await readPhiCmsAreaForRequest({
    loadArea: (areaRequest) => areaRequest.stage === "live" && areaRequest.sourcePreset === null
      ? liveAreaRead
      : loadArea(areaRequest),
    previewsArea: revision != null || review?.kind === "area",
    resolveShellSource: (modules) => resolvePhiCmsAreaShellSource({
      runtimeModuleCatalog: cmsBridge.runtimeModuleCatalog,
      area: resolvedRoute.area,
      modules,
      serverCapabilities: requestContext.serverCapabilities,
    }),
  });
  /*
   * The same table the page request compiles, from the same selection and the same shell: what the
   * shell's navigation links has to be what the request answers, assigned Public addresses and the
   * awarded root included.
   */
  const {
    activeModuleIds,
    routeTable,
    shellBinding: areaShellBinding,
    structure: exactAreaPreset,
  } = resolvePhiAreaRouteScope({
    runtimeModuleCatalog: cmsBridge.runtimeModuleCatalog,
    catalog: descriptorCatalog,
    area: resolvedRoute.area,
    read: storedArea,
    serverCapabilities: requestContext.serverCapabilities,
  });
  /*
   * The code-owned Shell only where the Site has none stored on it. Building it beside the read, to save
   * the round trip on a Site that never saved its Area, cost every other Site a full Shell instantiation
   * -- tree loaders, translations, the preset contract check -- on every request, thrown away unread.
   */
  const localAreaPreset = exactAreaPreset
    ? null
    : await buildPhiLocalCmsAreaPayload({
      binding: areaShellBinding,
      areaMask: resolvedAreaMask,
      siteId: requestContext.site.id,
      path: resolvedRoute.cmsPath,
      runtime,
      runtimeModuleCatalog: cmsBridge.runtimeModuleCatalog,
    });
  const baseResolvedAreaPreset: PhiResolvedCmsAreaPresetTree | null =
    exactAreaPreset?.preset ?? localAreaPreset?.preset ?? null;
  const composedAreaPreset = baseResolvedAreaPreset
    ? await composePhiCmsActiveAreaOverlayPresets({
        tree: baseResolvedAreaPreset,
        catalog: descriptorCatalog,
        activeModuleIds,
        siteId: requestContext.site.id,
        area: resolvedRoute.area,
        path: resolvedRoute.cmsPath,
        runtime,
        loadModuleMedia: createPhiModuleMediaLoader(requestContext.site.key),
      })
    : null;
  // The shell Header, Hero, and Footer Backgrounds live in this tree, and it is composed after the
  // page request resolved its own. Projecting here is what makes an Asset-bound shell Background
  // draw the same crop as an Image Widget -- and pick up an invalidated variant after a focal change.
  const resolvedAreaPreset = composedAreaPreset
    ? applyPhiBackgroundAssetProjection(
        composedAreaPreset,
        await resolvePhiBackgroundAssetProjection({
          runtime,
          trees: [composedAreaPreset],
        }),
      )
    : null;
  const runtimeWithAuthProvider = {
    ...runtime,
    authUiProvider: resolvePhiAuthUiRuntimeProjection(
      cmsBridge.runtimeModuleCatalog,
      activeModuleIds,
      resolvedRoute.area,
    ),
  };
  setPhiRequestRuntime(runtimeWithAuthProvider);
  setPhiRequestNavigationContext(
    resolvedRoute.area,
    descriptorCatalog,
    activeModuleIds,
    routeTable,
  );

  return {
    resolvedRoute,
    resolvedAreaPreset,
    areaModules: storedArea.modules,
    routeTable,
    request,
    runtime: runtimeWithAuthProvider,
    cookieHeader,
    requestContext,
  };
});

/**
 * Keys the per-request cache on the EFFECTIVE path rather than the passed one.
 *
 * A Layout receives no catch-all segments and a Page does, so keying on the argument gave the two a
 * different cache entry for the same request and resolved it twice. Sharing the entry is what lets the
 * Layout decide -- 404, refusal, redirect -- before the shell flushes and the status line commits.
 */
async function resolvePhiCmsRootPathKey(
  root: string,
  path: readonly string[] | undefined,
  cmsBridge: PhiCmsSiteBridge,
) {
  if (path?.length) {
    return path.map(decodePhiCmsPathSegment).join("\u0000");
  }
  // A static route always names its segments, so no segments is the root and nothing is derived.
  if (isPhiStaticCmsSiteBridge(cmsBridge)) {
    return "";
  }

  const { request } = await loadPhiCmsServerRequest(cmsBridge, root, path);
  const derived = derivePathSegmentsFromRequestPath(root, request.pathname);
  return derived?.length ? derived.join("\u0000") : "";
}

/**
 * One segment in the form the Site stores paths in: decoded.
 *
 * The same request reaches this file in both spellings -- Next hands the Page `%C3%BCber-uns` and other
 * readers `über-uns`, and the proxy's path header is always encoded -- so a key built from either as it
 * came gave the Layout and the Page two cache entries, and the Layout resolved the encoded one to a 404.
 * An encoded segment decodes to the stored one; a decoded one has nothing left to decode, unless it
 * holds a `%` that is no escape, which is then kept as written.
 */
function decodePhiCmsPathSegment(segment: string) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export async function loadPhiCmsRootScope({
  root,
  path,
  cmsBridge,
}: LoadPhiCmsRootRequestArgs) {
  const decodedRoot = decodePhiCmsPathSegment(root);
  return loadPhiCmsRootScopeCached(
    decodedRoot,
    await resolvePhiCmsRootPathKey(decodedRoot, path, cmsBridge),
    cmsBridge,
  );
}

const loadPhiCmsRootRequestCached = cache(async function loadPhiCmsRootRequestCached(
  root: string,
  pathKey: string,
  cmsBridge: PhiCmsSiteBridge,
) {
  const path = pathKey.length > 0 ? pathKey.split("\u0000") : undefined;
  const rootScope = await loadPhiCmsRootScope({
    root,
    path,
    cmsBridge,
  });
  const bridgeRuntime = cmsBridge.runtime;
  const loadResolvedRequest = cmsBridge.loadResolvedRequest;

  if (!loadResolvedRequest) {
    throw new Error("PhiCmsSiteBridge.loadResolvedRequest is required for CMS root rendering.");
  }

  const siteKey = bridgeRuntime?.siteKey?.trim() ?? "";
  if (!siteKey) {
    throw new Error("PhiCmsSiteBridge.runtime.siteKey is required for CMS root rendering.");
  }

  const resolvedRequest = await loadResolvedRequest({
    siteKey,
    locale: rootScope.resolvedRoute.locale,
    area: rootScope.resolvedRoute.area,
    path: rootScope.resolvedRoute.cmsPath,
    cookieHeader: rootScope.cookieHeader,
    searchParams: rootScope.request.searchParams,
    requestContext: rootScope.requestContext,
    runtimeModuleCatalog: cmsBridge.runtimeModuleCatalog,
  });
  const effectiveResolvedRequest = attachRuntimeRequest(
    resolvedRequest,
    rootScope.request,
  );

  if (effectiveResolvedRequest) {
    setPhiRequestRuntime(effectiveResolvedRequest.runtime);
  }

  return {
    resolvedRoute: rootScope.resolvedRoute,
    request: rootScope.request,
    runtime: rootScope.runtime,
    requestContext: rootScope.requestContext,
    resolvedAreaPreset: rootScope.resolvedAreaPreset,
    areaModules: rootScope.areaModules,
    routeTable: rootScope.routeTable,
    resolvedRequest: effectiveResolvedRequest,
  };
});

export async function loadPhiCmsRootRequest({
  root,
  path,
  cmsBridge,
}: LoadPhiCmsRootRequestArgs) {
  const decodedRoot = decodePhiCmsPathSegment(root);
  return loadPhiCmsRootRequestCached(
    decodedRoot,
    await resolvePhiCmsRootPathKey(decodedRoot, path, cmsBridge),
    cmsBridge,
  );
}

function normalizeRequestPathname(rawValue: string | null | undefined) {
  if (!rawValue?.trim()) {
    return undefined;
  }

  const pathname = rawValue.trim();
  return pathname.startsWith("/") ? pathname : `/${pathname}`;
}

function derivePathSegmentsFromRequestPath(
  root: string,
  pathname: string | undefined,
) {
  if (!pathname) {
    return undefined;
  }

  const segments = pathname.split("/").filter(Boolean).map(decodePhiCmsPathSegment);
  if (segments.length === 0) {
    return undefined;
  }

  if (segments[0]?.toLowerCase() !== root.trim().toLowerCase()) {
    return undefined;
  }

  const nested = segments.slice(1);
  return nested.length > 0 ? nested : undefined;
}
