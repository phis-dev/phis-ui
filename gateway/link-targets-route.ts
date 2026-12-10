import { jsonResponse, readPhiInternalRequestPath, splitPhiRequestPath } from "./route-handler-helpers";
import "server-only";

import type { NextRequest } from "next/server";

import {
  isPhiCmsAreaKey,
  phiCmsAreaAccessPolicy,
  resolvePhiCmsAreaMask,
  type PhiCmsAreaKey,
} from "../constants/cms-areas";
import { isKnownSpecialCmsRoot } from "../helpers/cms-routing";
import { canPhiViewerAccess } from "../types/access";
import { readPhiLinkTarget, type PhiLinkTarget } from "../types/references";
import { collectPhiLinkTargetReferences, resolvePhiLinkHref } from "../helpers/link-target";
import { isPhiRecord } from "../helpers/is-record";
import {
  resolvePhiCmsAreaBaseShellPresetBinding,
  resolvePhiCmsDescriptorCatalog,
} from "../plugins/runtime-modules/descriptor-compiler";
import { resolvePhiAreaRouteScope } from "../server-helpers/cms-request";
import { getPhiExactSiteArea } from "../server-helpers/cms";
import { resolveCmsRootRoute } from "../server-helpers/cms-route";
import { resolvePhiLinkTargetReferences } from "../server-helpers/cms-link-targets";
import { buildPhiBlockRuntime, loadPhiSiteRequestContext } from "../server-helpers/runtime";
import { runWithPhiRequestRuntime, setPhiRequestNavigationContext } from "../server-helpers/request-runtime";
import type { PhiSiteAreaBridgeLoader } from "./site-area-bridges";

/**
 * The most targets one request may name. A Collection page of cards names two per row at most (`href`,
 * `actionHref`), so a page of a hundred rows still fits; the browser sends more in several requests.
 */
export const PHI_LINK_TARGETS_MAX = 200;

/** One target's answer: the address, and how it opens -- `resolvePhiLinkHref`'s shape. `null` leads nowhere. */
export type PhiLinkTargetsRouteLink = { href: string; newTab: boolean; external: boolean } | null;

/** `POST /api/site/link-targets`: `{ path, targets }` in, `{ links }` out, one answer per target in its order. */
export type PhiLinkTargetsRouteResponse = { links: PhiLinkTargetsRouteLink[] };

/**
 * Where the link targets of rows a browser loaded lead, for the page the browser stands on
 * (COLLECTIONS.md, "Links in rows").
 *
 * A render resolves the targets its configs name before anything draws (`links`). Rows a Collection View
 * loads in the browser are not among them -- a Provider's row may carry a Page reference, and a browser
 * never resolves one (REFERENCES.md). The browser therefore asks here, once per load for every target it
 * has not asked about yet, and keeps each answer.
 *
 * The question is answered as the page's own render would answer it, and for nobody more than that:
 *
 * - The Area and the language come from the page's path, resolved as a request resolves it -- never from a
 *   parameter the browser could set (REFERENCES.md: Site and Area are resolution context, not browser
 *   authority). A viewer who may not enter that Area learns nothing.
 * - A Site Page resolves only published, as for a visitor: no preview is read here. A Module Page resolves
 *   on the Area's active route table, which this request compiles as the page's render does.
 * - The same resolver and the same `resolvePhiLinkHref` as the render; what does not resolve -- a deleted
 *   Page, a Module switched off, a route parameter nobody filled -- is `null`, which the browser draws as no
 *   link. An address elsewhere is answered as it stands.
 */
export function buildPhiLinkTargetsRouteHandler({
  loadAreaBridge,
}: {
  loadAreaBridge: PhiSiteAreaBridgeLoader;
}) {
  return async function POST(request: NextRequest) {
    const body: unknown = await request.json().catch(() => null);
    const rawTargets = isPhiRecord(body) && Array.isArray(body.targets) ? body.targets : null;
    const pathname = isPhiRecord(body) && typeof body.path === "string"
      ? readPhiInternalRequestPath(body.path, request.url)
      : null;
    if (!rawTargets || rawTargets.length > PHI_LINK_TARGETS_MAX || !pathname) {
      return jsonResponse({ error: "bad_request" }, 400);
    }

    // A value that is no target is answered as one that leads nowhere, in its place.
    const targets = rawTargets.map((entry) => readPhiLinkTarget(entry));
    const answer = (resolved: Parameters<typeof resolvePhiLinkHref>[1]): PhiLinkTargetsRouteResponse => ({
      links: targets.map((target) => resolvePhiLinkHref(target, resolved)),
    });
    const references = collectPhiLinkTargetReferences(
      targets.flatMap((target): { linkTarget: PhiLinkTarget }[] => (target ? [{ linkTarget: target }] : [])),
    );
    // Nothing to ask about: addresses elsewhere, or nothing that reads as a target.
    if (references.size === 0) {
      return jsonResponse(answer(null));
    }

    try {
      /*
       * The page's root as a request reads it: `/<area>/...` is that Area in the visitor's language, any
       * other root a locale of the Public Area. The Public home is `/<locale>`, so every page has a root.
       */
      const target = splitPhiRequestPath(pathname);
      if (!target) {
        return jsonResponse(answer(null));
      }
      const root = target.root.trim().toLowerCase();
      const rootArea: PhiCmsAreaKey = isKnownSpecialCmsRoot(root) && isPhiCmsAreaKey(root) ? root : "public";
      const bridge = await loadAreaBridge(rootArea);
      const resolvedRoute = bridge?.runtime ? await resolveCmsRootRoute(target.root, target.path, bridge.runtime) : null;
      // The Bridge loaded is the Area the path resolved to, or the question has no answer here.
      if (!bridge?.runtime || !resolvedRoute || resolvedRoute.area !== rootArea) {
        return jsonResponse(answer(null));
      }
      const { area, locale, cmsPath } = resolvedRoute;
      const { siteKey, apiBaseUrl, internalToken } = bridge.runtime;
      const cookieHeader = request.headers.get("cookie") ?? "";
      const requestContext = await loadPhiSiteRequestContext(siteKey, locale, cookieHeader, apiBaseUrl, internalToken);
      const catalog = resolvePhiCmsDescriptorCatalog(bridge.runtimeModuleCatalog);
      if (
        !catalog.areaDefinitions.get(area) ||
        !resolvePhiCmsAreaBaseShellPresetBinding(catalog, area) ||
        !canPhiViewerAccess(requestContext.viewer, phiCmsAreaAccessPolicy(area))
      ) {
        return jsonResponse(answer(null));
      }

      const storedArea = await getPhiExactSiteArea({
        path: cmsPath,
        apiBaseUrl,
        internalToken,
        siteKey,
        locale,
        cookieHeader,
      });
      const { activeModuleIds, routeTable } = resolvePhiAreaRouteScope({
        runtimeModuleCatalog: bridge.runtimeModuleCatalog,
        catalog,
        area,
        read: storedArea,
        serverCapabilities: requestContext.serverCapabilities,
      });
      /*
       * The render's own resolver, in a scope that holds what the render would have set up: the runtime of
       * this Area and language, and the Area's route table, which is where a Module Page is looked up.
       */
      const runtime = buildPhiBlockRuntime({ requestContext, areaMask: resolvePhiCmsAreaMask(area) });
      const resolved = await runWithPhiRequestRuntime(runtime, () => {
        setPhiRequestNavigationContext(area, catalog, activeModuleIds, routeTable);
        return resolvePhiLinkTargetReferences(references, runtime);
      });
      return jsonResponse(answer(resolved));
    } catch (error) {
      console.warn("[phi-link-targets] Link target resolution failed.", { pathname, error });
      return jsonResponse(answer(null));
    }
  };
}
