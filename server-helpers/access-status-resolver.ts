import "server-only";

import { resolvePhiCmsPageRedirect } from "../components/cms/phi-cms-page-redirect";
import { registerPhiAccessStatusResolver, type PhiAccessStatusQuery } from "../gateway/access-state";
import { PHI_CMS_SPECIAL_ROOTS } from "../helpers/cms-routing";
import { canPhiViewerAccess } from "../types/access";
import type { PhiCmsSiteBridge } from "../types/cms-plugins";
import { resolvePhiCmsLookup } from "./cms-lookup";
import { loadPhiSiteRequestContext } from "./runtime";

/**
 * The status of a request the render never saw, asked the way the render would answer an anonymous visitor.
 *
 * The proxy hands every cookieless, queryless Public GET to the static tree, and a cache hit there runs no
 * code at all, so the 404 the render notes (`notePhiAccessRefusal`) never happens for it. The access buffer
 * therefore asks this function at flush time, once per path and publish (`gateway/access-buffer.ts`). It is
 * the lookup the sitemap and the search index already run: same routing table, same access checks, no
 * request state.
 *
 * Only what is certain is answered. A Page that is found and open to everybody is 200, a forwarding Page
 * is 307, nothing there is 404. A Page with an access rule, a path under another Area's root, or a refusal
 * that is not a 404 stays `null`: the record then says nothing rather than something that may be wrong. A failure is thrown, not turned into `null`, so the buffer does not remember it.
 */

const SPECIAL_ROOTS = new Set<string>(PHI_CMS_SPECIAL_ROOTS);

/**
 * What a Next control-flow error says, from its `digest`: `notFound()` and the access refusals carry
 * `NEXT_HTTP_ERROR_FALLBACK;<status>`, `redirect()` carries `NEXT_REDIRECT;<type>;<url>;<status>;`. Anything
 * else is a real failure and is rethrown by the caller.
 */
function readNextControlFlowStatus(error: unknown): number | null | undefined {
  const digest = typeof error === "object" && error !== null ? (error as { digest?: unknown }).digest : undefined;
  if (typeof digest !== "string") return undefined;
  const parts = digest.split(";");
  if (parts[0] === "NEXT_HTTP_ERROR_FALLBACK") return parts[1] === "404" ? 404 : null;
  if (parts[0] === "NEXT_REDIRECT") {
    const status = Number(parts[3]);
    return Number.isInteger(status) && status >= 300 && status < 400 ? status : 307;
  }
  return undefined;
}

function createPhiAccessStatusResolver(bridge: PhiCmsSiteBridge) {
  return async function resolvePhiAccessStatus({ path, locale }: PhiAccessStatusQuery): Promise<number | null> {
    const runtime = bridge.runtime;
    if (!runtime) return null;
    // The record's path names its locale first; the lookup takes the Public Area's own path.
    const segments = path.split("/").filter(Boolean).slice(1);
    if (segments[0] && SPECIAL_ROOTS.has(segments[0].toLowerCase())) return null;
    const requestContext = await loadPhiSiteRequestContext(
      runtime.siteKey,
      locale,
      "",
      runtime.apiBaseUrl,
      runtime.internalToken,
    );
    try {
      const resolved = await resolvePhiCmsLookup({
        bridge,
        area: "public",
        locale,
        path: `/${segments.join("/")}`,
        cookieHeader: "",
        requestContext,
      });
      if (!resolved) return 404;
      const page = resolved.page.page;
      if (resolvePhiCmsPageRedirect(page, locale) != null) return 307;
      return canPhiViewerAccess(resolved.runtime.viewer, page.accessPolicy) ? 200 : null;
    } catch (error) {
      const status = readNextControlFlowStatus(error);
      if (status === undefined) throw error;
      return status;
    }
  };
}

/** Makes this Area's Bridge the one the access buffer asks; the Public Area host calls it beside the search index's. */
export function registerPhiPublicAccessStatus(bridge: PhiCmsSiteBridge) {
  registerPhiAccessStatusResolver(createPhiAccessStatusResolver(bridge));
}
