import { PHIS_MEMBER_TOKEN_HEADER, PHIS_SITE_READY_PATH } from "@phis/contracts/http";
import type { PhiMemberTokenRefusal } from "@phis/contracts/member-token";
import type { NextRequest } from "next/server";

import { readPhiMemberTokenRelay } from "../next/member-token-relay";
import { PhiNextProxy, type PhiNextProxyHandler, type PhiNextProxyHandlers } from "../net/phi-next-proxy";
import { clearPhiSiteReadCache } from "./site-read-cache";
import type { PhiSiteAreaBridgeLoader } from "./site-area-bridges";

export type BuildPhiSiteProxyHandlersOptions = {
  upstreamBaseUrl: string;
  timeoutMs: number;
  buildHeaders: Parameters<typeof PhiNextProxy>[0]["buildHeaders"];
  logLabel?: string;
  missingBaseUrlMessage?: string;
  /**
   * The Site's own Modules, for the paths under `/api/site` that are answered here rather than upstream.
   *
   * A Site mounts one door and hands over one thing, and which paths never leave is decided in this
   * package. A Site's route files are written once and then belong to the installation, so a decision
   * spelled as a file path there could never be revised; @phis/ui arrives through its dependency.
   */
  loadAreaBridge: PhiSiteAreaBridgeLoader;
};

/** The segment of the readiness route after `/api/site/`, from the path phis writes into its health checks. */
const READY_SEGMENT = PHIS_SITE_READY_PATH.slice("/api/site/".length) as typeof PHIS_SITE_READY_PATH extends `/api/site/${infer Segment}` ? Segment : never;

/**
 * The paths under `/api/site` that Core cannot answer, because the answer is in the Site.
 *
 * `forms` resolves the submit handler a Module registered before anything goes upstream;
 * `module-diagnostics` compares what this Site's Modules require against what its server offers;
 * `navigation-target` resolves where a forwarding Area root would send this viewer; and
 * `dashboard-cards` fans the Area's active Modules in to one list of cards, then answers each card's
 * payload; `page-references` lists the Pages of an Area a link may point at; `link-targets` resolves the
 * link targets of rows a browser loaded for the page it stands on (`gateway/link-targets-route.ts`); and
 * `signet` delivers the Theme's Signet as a picture, the address the document head and `/favicon.ico` lead
 * to (`gateway/signet-route.ts`). All seven read the Site's own Module catalogs, which phi-server
 * deliberately knows nothing about. `ready` is this process's own readiness, for a balancer and a rollout
 * (`gateway/ready-route.ts`): only the process can say whether it is drained, and Core is not asked.
 *
 * They are one segment each and matched exactly, so nothing deeper is captured by accident: an Asset
 * under `/api/site/media/...` goes upstream as it always did. It is also why `dashboard-cards` names
 * the card it wants in a query parameter rather than in a second segment.
 */
const LOCALLY_ANSWERED = [
  "forms",
  "module-diagnostics",
  "navigation-target",
  "dashboard-cards",
  "page-references",
  "link-targets",
  "signet",
  READY_SEGMENT,
] as const;

type PhiLocallyAnsweredPath = (typeof LOCALLY_ANSWERED)[number];

function locallyAnswered(path: string[] | undefined): PhiLocallyAnsweredPath | null {
  const first = path?.length === 1 ? path[0] : null;
  return LOCALLY_ANSWERED.find((candidate) => candidate === first) ?? null;
}

/**
 * Loaded when a request asks for it, never when the door is mounted.
 *
 * Resolving a Form, a diagnostic or a navigation target reaches deep into the rendering side of this
 * package. Importing that at module scope would put it in the graph of a route that for nearly every
 * request only copies bytes to Core and back.
 */
async function buildLocallyAnsweredHandlers(
  answered: PhiLocallyAnsweredPath,
  { upstreamBaseUrl, timeoutMs, buildHeaders, loadAreaBridge }: BuildPhiSiteProxyHandlersOptions,
  proxied: PhiNextProxyHandler,
): Promise<Partial<PhiNextProxyHandlers>> {
  if (answered === "forms") {
    const { buildPhiSiteFormRouteHandlers } = await import("./site-form-route");
    const handlers = buildPhiSiteFormRouteHandlers({
      upstreamBaseUrl,
      timeoutMs,
      missingBaseUrlMessage: "Missing apiBaseUrl for /api/site/forms proxy.",
      buildHeaders: (request) => buildHeaders(request, undefined),
      loadAreaBridge,
    });
    return { GET: handlers.GET, POST: handlers.POST };
  }
  if (answered === "module-diagnostics") {
    const { buildPhiSiteModuleDiagnosticsRouteHandler } = await import("./module-diagnostics-route");
    return { GET: buildPhiSiteModuleDiagnosticsRouteHandler({ loadAreaBridge }) };
  }
  if (answered === "dashboard-cards") {
    const { buildPhiDashboardCardsRouteHandler } = await import("./dashboard-cards-route");
    return { GET: buildPhiDashboardCardsRouteHandler({ loadAreaBridge }) };
  }
  if (answered === "page-references") {
    const { buildPhiPageReferencesRouteHandler } = await import("./page-references-route");
    return { GET: buildPhiPageReferencesRouteHandler({ loadAreaBridge }) };
  }
  if (answered === "link-targets") {
    const { buildPhiLinkTargetsRouteHandler } = await import("./link-targets-route");
    return { POST: buildPhiLinkTargetsRouteHandler({ loadAreaBridge }) };
  }
  if (answered === READY_SEGMENT) {
    const { buildPhiSiteReadyRouteHandler } = await import("./ready-route");
    return { GET: buildPhiSiteReadyRouteHandler() };
  }
  if (answered === "signet") {
    const { buildPhiSignetRouteHandler } = await import("./signet-route");
    return { GET: buildPhiSignetRouteHandler({ loadAreaBridge, proxied }) };
  }
  const { buildPhiNavigationTargetRouteHandler } = await import("./navigation-target-route");
  return { GET: buildPhiNavigationTargetRouteHandler({ loadAreaBridge }) };
}

/**
 * Writes that are one person's own and change nothing the read cache holds. The cache keeps the Site's
 * config, Navigation overlays, capabilities and Area doors -- what a publish changes. A Dashboard card
 * dismissed, a message written, an avatar changed are a person's business, and emptying the Site's
 * cache for each of them left it cold for everybody as soon as a few people were signed in.
 */
const PERSONAL_WRITE_SEGMENTS = new Set(["user-state", "threads", "account"]);

function isPersonalWrite(path: readonly string[] | undefined) {
  return path?.[0] !== undefined && PERSONAL_WRITE_SEGMENTS.has(path[0]);
}

/**
 * A write Core accepted may have changed what this Site process keeps in its read cache. Which writes do
 * is not worth listing: config and Navigation carry the theme draft, settings, logo revision and Page
 * paths, and a list would fall behind the next endpoint. Every accepted write clears it, except the
 * personal ones named above, which cannot have.
 *
 * Translations are not cleared here. The next Site config read carries their change markers, and
 * helpers/translation-cache.ts empties only a store whose marker moved.
 */
function clearingReadCacheOnWrite(handler: PhiNextProxyHandler): PhiNextProxyHandler {
  return async (request, context) => {
    const response = await handler(request, context);
    if (response.ok && !isPersonalWrite((await context.params).path)) {
      clearPhiSiteReadCache();
    }
    return response;
  };
}

/**
 * A CMS structure write is checked against the Widgets' own parsers before it goes upstream
 * (`site-cms-write-validation.ts`), so a config no Widget can read is refused with the field it is in
 * rather than stored and left out of the live page. An import carries whole Areas and Pages and is
 * checked the same way, each against its own Area. Loaded with the first such write.
 */
function validatingCmsStructureWrite(
  handler: PhiNextProxyHandler,
  loadAreaBridge: PhiSiteAreaBridgeLoader,
): PhiNextProxyHandler {
  return async (request, context) => {
    const path = (await context.params).path;
    if (path?.[0] === "cms") {
      const { isPhiCmsImportPath, validatePhiCmsImport, validatePhiCmsStructureWrite } =
        await import("./site-cms-write-validation");
      const validate = isPhiCmsImportPath(path) ? validatePhiCmsImport : validatePhiCmsStructureWrite;
      const refusal = await validate(request, loadAreaBridge);
      if (refusal) return refusal;
    }
    return handler(request, context);
  };
}

/**
 * A body on its way to storage through this door, bounded by the browser that sends it and not by the
 * proxy's clock -- on a slow link it takes longer than any timeout that suits a read:
 *
 * - one part of a CDN upload, `PUT /api/site/admin/cdn/uploads/<token>/parts/<n>`, up to 16 MiB that Core
 *   streams on to the bucket;
 * - a Media body sent whole (`proxy-stream`, a Space on a Local Storage Profile),
 *   `PUT /api/site/media/uploads/<token>`, up to the Site's largest object.
 *
 * Exactly these shapes and this verb: init, report and finalize keep the timeout.
 */
export function isPhiUnboundedSiteRequest(request: Pick<Request, "method">, path: readonly string[] | undefined) {
  if (request.method !== "PUT" || !path) return false;
  const cdnPart = path.length === 6 &&
    path[0] === "admin" && path[1] === "cdn" && path[2] === "uploads" && path[4] === "parts";
  const mediaBody = path.length === 3 && path[0] === "media" && path[1] === "uploads" && path[2] !== "init";
  return cdnPart || mediaBody;
}

type PhiMemberTokenRelay = ReturnType<typeof readPhiMemberTokenRelay>;

const memberTokenRelays = new WeakMap<NextRequest, PhiMemberTokenRelay>();

/** The relay's verdict on a request, reached once and shared by everything at this door that asks. */
function memberTokenRelayOf(request: NextRequest): PhiMemberTokenRelay {
  let relay = memberTokenRelays.get(request);
  if (relay === undefined) {
    relay = readPhiMemberTokenRelay(request);
    memberTokenRelays.set(request, relay);
  }
  return relay;
}

/**
 * What the header timeout does not bound:
 *
 * - every request with a member token the relay accepts. Its caller is a program on this host, which waits
 *   with its own clock, and many of its calls run long (an Add-on command, an export, a publish);
 * - a CMS import, `POST /api/site/cms/import` and `.../import/publish`, from anybody: a write Core works on
 *   for longer than any timeout that suits a read.
 *
 * Either way the rule of the method stays: a write is not cancelled by a caller that leaves, a read is.
 */
function isPhiUntimedSiteRequest(request: NextRequest, path: readonly string[] | undefined) {
  const relay = memberTokenRelayOf(request);
  if (relay && "token" in relay) return true;
  const route = path?.join("/");
  return request.method === "POST" && (route === "cms/import" || route === "cms/import/publish");
}

/**
 * A member's token, attached after the Site's header builder removed every `x-phis-*` the caller sent. It
 * goes without the cookie: the request then acts as the token's member and as nobody else. A request the
 * relay refuses never gets here.
 */
function relayingMemberToken(
  buildHeaders: BuildPhiSiteProxyHandlersOptions["buildHeaders"],
): BuildPhiSiteProxyHandlersOptions["buildHeaders"] {
  return (request, path) => {
    const headers = buildHeaders(request, path);
    const relay = memberTokenRelayOf(request);
    if (relay && "token" in relay) {
      headers.delete("cookie");
      headers.set(PHIS_MEMBER_TOKEN_HEADER, relay.token);
    }
    return headers;
  };
}

/** What the Site answers itself runs without a member: no token opens it. */
function refuseTokenForLocalAnswer() {
  const body: PhiMemberTokenRefusal = { error: "No member token opens this route.", code: "member_token_route" };
  return Response.json(body, { status: 403 });
}

export function buildPhiSiteProxyHandlers(
  options: BuildPhiSiteProxyHandlersOptions,
): PhiNextProxyHandlers {
  const {
    upstreamBaseUrl,
    timeoutMs,
    buildHeaders,
    logLabel = "[phis-ui][/api/site proxy]",
    missingBaseUrlMessage = "Missing apiBaseUrl for /api/site proxy.",
  } = options;
  const handlers = PhiNextProxy({
    upstreamBaseUrl,
    upstreamPrefix: "/api/site",
    timeoutMs,
    logLabel,
    missingBaseUrlMessage,
    buildHeaders: relayingMemberToken(buildHeaders),
    buildFetchInit: () => ({ cache: "no-store" }),
    unboundedRequest: isPhiUnboundedSiteRequest,
    untimedRequest: isPhiUntimedSiteRequest,
  });

  // Built once per path and kept, so a Site that answers Forms all day pays the import a single time.
  const built = new Map<PhiLocallyAnsweredPath, Promise<Partial<PhiNextProxyHandlers>>>();

  /**
   * The local answer where there is one, and upstream otherwise.
   *
   * Wrapped around the proxy rather than beside it, which is what keeps the read cache out of the local
   * paths: a Form submit reaches Core through its own resolution and does not touch what this Site has
   * cached to render with. A method a local path does not offer is 405 and never a proxied request, so
   * an address that is answered here is answered here for every verb -- with the `Allow` header and the
   * fallback from HEAD to GET that these paths had from Next while they were route files of their own.
   */
  function answeringLocally(
    method: keyof PhiNextProxyHandlers,
    proxied: PhiNextProxyHandler,
  ): PhiNextProxyHandler {
    return async (request, context) => {
      // Before anything reads the body: who may not carry a token gets no further.
      const relay = memberTokenRelayOf(request);
      if (relay && "refusal" in relay) return relay.refusal;
      const answered = locallyAnswered((await context.params).path);
      if (!answered) {
        return proxied(request, context);
      }
      if (relay) return refuseTokenForLocalAnswer();
      let pending = built.get(answered);
      if (!pending) {
        pending = buildLocallyAnsweredHandlers(answered, options, handlers.GET);
        built.set(answered, pending);
      }
      const answeredHandlers = await pending;
      const local = answeredHandlers[method] ?? (method === "HEAD" ? answeredHandlers.GET : undefined);
      if (!local) {
        const allow = Object.keys(answeredHandlers).join(", ");
        return new Response(null, { status: 405, headers: { allow } });
      }
      return local(request, context);
    };
  }

  return {
    GET: answeringLocally("GET", handlers.GET),
    HEAD: answeringLocally("HEAD", handlers.HEAD),
    OPTIONS: answeringLocally("OPTIONS", handlers.OPTIONS),
    POST: answeringLocally("POST", validatingCmsStructureWrite(clearingReadCacheOnWrite(handlers.POST), options.loadAreaBridge)),
    PUT: answeringLocally("PUT", validatingCmsStructureWrite(clearingReadCacheOnWrite(handlers.PUT), options.loadAreaBridge)),
    PATCH: answeringLocally("PATCH", validatingCmsStructureWrite(clearingReadCacheOnWrite(handlers.PATCH), options.loadAreaBridge)),
    DELETE: answeringLocally("DELETE", clearingReadCacheOnWrite(handlers.DELETE)),
  };
}
