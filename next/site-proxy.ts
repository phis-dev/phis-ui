import { NextRequest, NextResponse } from "next/server";
import { isPhiAssetOrBackendPath } from "./static-asset-path";
import { answerPhiWellKnownRequest, isPhiWellKnownPath } from "./well-known";
import { PHI_SIGNET_ALIAS_PARAM, PHI_SIGNET_ALIAS_PATHS, PHI_SIGNET_PATH } from "../helpers/phi-signet-paths";
import { PHI_SITE_SESSION_COOKIE } from "../constants/site-cookies";

import { PHI_CMS_SPECIAL_ROOTS } from "../helpers/cms-routing";
import { localizePath } from "../helpers/locale";
import {
  extractLocalePrefix,
} from "../helpers/site-locale-config";
import { readPhiSiteRuntimeConfigSync } from "../helpers/site-runtime";
import { fetchResolvedSiteLocale, fetchSiteLocaleConfig } from "../server-helpers/site-locale";
import {
  PHIS_ACCESS_REQUEST_ID_HEADER,
  PHIS_CLIENT_NAVIGATION_HEADER,
  PHIS_REQUEST_PATH_HEADER,
  PHIS_REQUEST_SEARCH_HEADER,
} from "../constants/http-headers";
import { peekPhiAreaRootDoor } from "../gateway/area-root-door";
import { readPhiServerApiCredentials } from "../helpers/phis-server-credentials";
import { getResolvedSiteConfig } from "../gateway/site-config";
import {
  PHI_COLOR_SCHEME_COOKIE,
  PHI_THEME_MODE_COOKIE,
  normalizePhiColorSchemeHint,
  normalizePhiThemeModePreference,
  resolvePhiThemeMode,
} from "../theme/phi-theme-mode";
import { PHI_STATIC_RENDER_PREFIX } from "../helpers/static-render-path";
import { recordPhiAccessRequest, type PhiAccessRequestRecord } from "./access-record";
import { notePhiAccessStaticRender } from "../gateway/access-state";

export { PHI_STATIC_RENDER_PREFIX };


/*
 * Query parameters a static render may ignore: campaign tags nobody's page reads, and `_rsc`, which Next
 * adds to a client navigation's own request. Any other parameter can change what a page shows -- a
 * review, a revision, a token a form reads -- so a request carrying one is rendered for itself.
 */
const PHI_STATIC_RENDER_IGNORED_QUERY = /^(?:utm_[a-z0-9_]+|gclid|fbclid|_rsc)$/i;

const KNOWN_SPECIAL_ROOTS = new Set<string>(PHI_CMS_SPECIAL_ROOTS);

/*
 * The proxy writes no locale cookie.
 *
 * `phis_locale` is the viewer's own choice, and it outranks the browser's Accept-Language. Writing it on
 * every prefixed request and on every redirect turned any visit to `/en/...` -- a link, a Builder
 * preview -- into a choice nobody made, and from then on `/` sent a German browser to `/en/`. The
 * cookie is written where a viewer chooses: the locale switch.
 */

/**
 * Whether the browser is navigating within the app rather than asking for a document.
 *
 * Not `RSC` and not `_rsc`. Both were measured absent here: Next consumes its own routing markers before
 * the proxy runs, and strips the query parameter from `request.url` as well -- so the header a Server
 * Component cannot read is one the proxy cannot read either. What survives is the browser's own
 * `Sec-Fetch-Dest`, which says `document` for a navigation the browser performs and `empty` for a fetch
 * the app performs, and which nothing in between rewrites.
 *
 * Absent is read as a document, which is the safe answer: it keeps the status line for anything that is
 * not a browser -- a crawler, `curl`, a health check -- and the status line is what a forwarding Area root
 * needs so it is not filed as a page.
 *
 * Only `empty` is the app's fetch. Every other value is the browser loading something as itself -- an
 * `iframe` or `embed` is a document in a frame, a Builder preview among them -- and wants the same
 * status line a top-level document gets.
 */
function isPhiClientNavigation(request: NextRequest) {
  return request.headers.get("sec-fetch-dest") === "empty";
}


function readSiteRuntime() {
  return readPhiSiteRuntimeConfigSync();
}

async function readLocaleConfig(runtimeConfig: ReturnType<typeof readSiteRuntime>) {
  return fetchSiteLocaleConfig({
    apiBaseUrl: readPhiServerApiCredentials().apiBaseUrl,
    internalToken: readPhiServerApiCredentials().internalToken,
    siteKey: runtimeConfig.site.key,
  });
}

async function resolveRedirectLocale(
  request: NextRequest,
  runtimeConfig: ReturnType<typeof readSiteRuntime>,
) {
  const resolved = await fetchResolvedSiteLocale({
    apiBaseUrl: readPhiServerApiCredentials().apiBaseUrl,
    internalToken: readPhiServerApiCredentials().internalToken,
    siteKey: runtimeConfig.site.key,
    acceptLanguage: request.headers.get("accept-language"),
    cookieHeader: request.headers.get("cookie"),
  });
  return resolved.locale;
}

/**
 * Whether one render may answer this request for every visitor it matches.
 *
 * Only outside development, where Next keeps what it rendered at all; only a read; only without a Site
 * session, because a signed-in visitor can be shown what an anonymous one is not; and only without a
 * query that could change the page.
 */
function isPhiStaticRenderRequest(request: NextRequest) {
  if (process.env.NODE_ENV !== "production") return false;
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (request.cookies.get(PHI_SITE_SESSION_COOKIE)?.value) return false;
  for (const key of request.nextUrl.searchParams.keys()) {
    if (!PHI_STATIC_RENDER_IGNORED_QUERY.test(key)) return false;
  }
  return true;
}

/**
 * The static tree's address for a Public page: `/static-render/<marker>/<mode>/<locale>/<path>`.
 *
 * The marker is what makes a publish visible. It joins the Site's read marker with its translation
 * markers, so any published change, or any translation, names a new address -- a page cached under the
 * old one is never asked for again, in this process or any other, without anybody telling them.
 *
 * The mode is what this viewer chose, and the colour scheme their browser reported where they chose
 * nothing -- the same question `resolvePhiThemeMode` answers for a dynamic render, asked here so both
 * trees agree. It stays two renders per page either way: the preference decides which of the two a
 * viewer is handed, never how many there are.
 */
async function resolvePhiStaticRenderUrl(
  request: NextRequest,
  runtimeConfig: ReturnType<typeof readSiteRuntime>,
  access: PhiAccessRequestRecord | null,
) {
  const credentials = readPhiServerApiCredentials();
  const site = await getResolvedSiteConfig({
    apiBaseUrl: credentials.apiBaseUrl,
    internalToken: credentials.internalToken,
    siteKey: runtimeConfig.site.key,
  });
  const marker = [site.readMarker, site.translationMarkers.global, site.translationMarkers.site]
    .map((part) => String(part).replace(/[^A-Za-z0-9-]/g, "_"))
    .join(".");
  // No render runs for this request (a cache hit runs none), so the flush asks for its status by this marker.
  if (access) notePhiAccessStaticRender(access.record, marker);
  const mode = resolvePhiThemeMode(
    normalizePhiThemeModePreference(request.cookies.get(PHI_THEME_MODE_COOKIE)?.value),
    normalizePhiColorSchemeHint(request.cookies.get(PHI_COLOR_SCHEME_COOKIE)?.value),
  );
  const url = new URL(`${PHI_STATIC_RENDER_PREFIX}/${marker}/${mode}${request.nextUrl.pathname}`, request.url);
  /*
   * Plain HTTP, whatever the visitor's request said. Behind a proxy that terminates TLS the request
   * arrives as `https` through `X-Forwarded-Proto`, and wherever Next counts this rewrite as external (see
   * `readPhiStaticRenderPass`) it fetches the address from this process -- which speaks HTTP only, so an
   * `https` address failed every Public page with a TLS error and a 500.
   */
  url.protocol = "http:";
  return url;
}

const PHI_STATIC_RENDER_PASS_HEADER = "x-phis-static-render";
const PHI_STATIC_RENDER_PASS_KEY = Symbol.for("phis-ui.static-render-pass");

/**
 * What lets a rewrite into the static tree through when it comes back to this proxy.
 *
 * It does come back whenever the server was told an address to listen on (`next start -H`, or `HOSTNAME`
 * for the standalone server): Next compares a rewrite's origin with that address, while the URL it hands
 * the proxy always says `localhost`, so it counts the rewrite as external and fetches it from itself over
 * HTTP -- through this proxy, which refuses the static tree's own address. The rewrite carries this
 * process's pass in a request header; a visitor who types the address cannot know it.
 */
function readPhiStaticRenderPass() {
  const holder = globalThis as typeof globalThis & { [PHI_STATIC_RENDER_PASS_KEY]?: string };
  holder[PHI_STATIC_RENDER_PASS_KEY] ??= crypto.randomUUID();
  return holder[PHI_STATIC_RENDER_PASS_KEY];
}

/** The proxy's own 307, with the status on the record it buffered: no render follows to say it. */
function redirectPhiAccess(access: PhiAccessRequestRecord | null, url: URL) {
  if (access) access.record.status = 307;
  return NextResponse.redirect(url, 307);
}

export async function proxyPhiNextSiteRequest(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // Before anything about locales: these addresses are the domain's, not a page's (`well-known.ts`).
  if (isPhiWellKnownPath(pathname)) {
    return answerPhiWellKnownRequest(request, readSiteRuntime().site.key);
  }
  /*
   * The static tree is reached through the rewrite below and never by its own address. A marker in a URL
   * anybody can type would let them fill every process's cache with renders nobody else will ask for.
   */
  if (pathname === PHI_STATIC_RENDER_PREFIX || pathname.startsWith(`${PHI_STATIC_RENDER_PREFIX}/`)) {
    return request.headers.get(PHI_STATIC_RENDER_PASS_HEADER) === readPhiStaticRenderPass()
      ? NextResponse.next()
      : new NextResponse(null, { status: 404 });
  }
  const signetAlias = request.method === "GET" || request.method === "HEAD"
    ? PHI_SIGNET_ALIAS_PATHS[pathname]
    : undefined;
  if (signetAlias) {
    /*
     * The paths a browser asks for without reading the document: Safari takes no icon from a data URL
     * and asks for these instead. They are answered by the Site's Signet route, which has the picture
     * and says 404 where there is none or it is not a PNG for the Apple paths. A rewrite, so the address
     * the browser asked for stays what it asked for. This stands in front of a file of the Site's own
     * at the same path, which is the cost of needing no file in the Site (THEME.md, Signet).
     *
     * Plain HTTP for the same reason as the static tree's address below: behind a proxy that terminates
     * TLS `request.url` says `https://localhost:<port>`, and Next fetches a rewrite it counts as external
     * from this process, which speaks HTTP only (`EPROTO`, a 500 on `/favicon.ico`).
     */
    const target = new URL(PHI_SIGNET_PATH, request.url);
    target.protocol = "http:";
    target.searchParams.set(PHI_SIGNET_ALIAS_PARAM, signetAlias);
    return NextResponse.rewrite(target);
  }
  if (isPhiAssetOrBackendPath(pathname)) {
    /*
     * `x-locale` is this proxy's word, set below from the path. A backend route resolves its locale
     * through the same request reader as a page, so a value the browser sent under that name must not
     * reach it either.
     */
    if (!request.headers.has("x-locale")) {
      return NextResponse.next();
    }
    const backendHeaders = new Headers(request.headers);
    backendHeaders.delete("x-locale");
    return NextResponse.next({ request: { headers: backendHeaders } });
  }

  const runtimeConfig = readSiteRuntime();
  const localeConfig = await readLocaleConfig(runtimeConfig);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("x-locale");
  // The proxy's word, like `x-locale`: only a record this proxy buffered may be named.
  requestHeaders.delete(PHIS_ACCESS_REQUEST_ID_HEADER);
  /*
   * The one fact a Server Component cannot ask for: whether this is a client navigation.
   *
   * Next consumes `RSC` before `headers()` sees it -- measured -- so it is copied under a name of our own
   * (constants/http-headers.ts). Set on every branch that forwards the request into the app, and set to
   * `0` rather than left out, because absent and false are different answers everywhere else in this file.
   */
  requestHeaders.set(PHIS_CLIENT_NAVIGATION_HEADER, isPhiClientNavigation(request) ? "1" : "0");
  const prefixedLocale = extractLocalePrefix(pathname, localeConfig);
  /*
   * The page request is noted for the Site's access records, while the Site records. Nothing here waits for
   * Core after the process's first request, and the answer below sets a status on the record only where
   * this proxy gives it (a redirect); a missing page sets its own, by the id the render reads.
   */
  const access = await recordPhiAccessRequest({
    method: request.method,
    pathname,
    headers: request.headers,
    locale: prefixedLocale,
    navigation: isPhiClientNavigation(request),
    credentials: {
      apiBaseUrl: readPhiServerApiCredentials().apiBaseUrl,
      internalToken: readPhiServerApiCredentials().internalToken,
      siteKey: runtimeConfig.site.key,
    },
  });
  if (access) requestHeaders.set(PHIS_ACCESS_REQUEST_ID_HEADER, access.id);

  if (prefixedLocale) {
    // The static tree names the locale by its own segment, so only an exact one goes there -- in the
    // Site's own spelling, which is how `prefixedLocale` comes back; lowercasing kept `pt-BR` out.
    const localeSegment = pathname.split("/").filter(Boolean)[0];
    if (localeSegment === prefixedLocale && isPhiStaticRenderRequest(request)) {
      const passHeaders = new Headers(request.headers);
      // The proxy's word, as above: the static tree names no record, and a caller's id must not reach it.
      passHeaders.delete(PHIS_ACCESS_REQUEST_ID_HEADER);
      passHeaders.set(PHI_STATIC_RENDER_PASS_HEADER, readPhiStaticRenderPass());
      return NextResponse.rewrite(await resolvePhiStaticRenderUrl(request, runtimeConfig, access), {
        request: { headers: passHeaders },
      });
    }
    requestHeaders.set("x-locale", prefixedLocale);
    requestHeaders.set(PHIS_REQUEST_PATH_HEADER, pathname);
    requestHeaders.set(PHIS_REQUEST_SEARCH_HEADER, search);
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  const firstSegment = pathname.split("/").filter(Boolean)[0]?.toLowerCase() ?? "";
  if (firstSegment === "public") {
    const preferredLocale = await resolveRedirectLocale(request, runtimeConfig);
    const publicPath = pathname.replace(/^\/public(?=\/|$)/i, "") || "/";
    return redirectPhiAccess(access, new URL(localizePath(preferredLocale, publicPath) + search, request.url));
  }

  if (KNOWN_SPECIAL_ROOTS.has(firstSegment)) {
    /*
     * An Area root forwards, and here is the cheapest place to do it.
     *
     * Only when a render already worked out where this Area's door leads (gateway/area-root-door.ts).
     * Cold, or after a publish swept the cache, this knows nothing and the render below forwards as it
     * always did -- so nothing depends on the cache being warm, and one request is all it costs to warm
     * it.
     *
     * The point is the status line's position rather than its number. A forward decided inside the
     * render reaches a client navigation as a serialised redirect, and applying one across a change of
     * Area leaves Next's router asking for the same address at request speed. Issued here it is an
     * ordinary HTTP 307, answered before there is a router state tree to disagree with: one navigation
     * instead of dozens, and an unchanged document path.
     *
     * Access is not decided here and must not be -- this runs without a descriptor catalog and without
     * an Area preset. The destination is inside the same Area as the address asked for, so whatever the
     * Area would have refused, it still refuses one hop later.
     */
    if (pathname.replace(/\/+$/u, "").toLowerCase() === `/${firstSegment}`) {
      const door = await peekPhiAreaRootDoor(firstSegment);
      if (door && door !== pathname) {
        return redirectPhiAccess(access, new URL(door + search, request.url));
      }
    }
    /**
     * Protected roots are forwarded rather than gated here. This runs in middleware, with no descriptor
     * catalog and no Area preset, so it cannot know whether an Auth Module owns `/login` on this Site --
     * and a Site that disabled the Module was sent to a 404 that reports a missing page where access is
     * refused. `PhiCmsRootLayout` already resolves the catalog and owns both the redirect and the
     * refusal; see `AUTHENTICATION.md` section 6.
     */
    requestHeaders.set(PHIS_REQUEST_PATH_HEADER, pathname);
    requestHeaders.set(PHIS_REQUEST_SEARCH_HEADER, search);
    const response = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
    return response;
  }

  const preferredLocale = await resolveRedirectLocale(request, runtimeConfig);
  /*
   * Through localizePath, which writes the root as `/en` rather than `/en/`: the trailing slash made
   * Next answer the first redirect with a second one, a 308 to `/en`, on every visit to `/`.
   */
  return redirectPhiAccess(access, new URL(localizePath(preferredLocale, pathname) + search, request.url));
}
