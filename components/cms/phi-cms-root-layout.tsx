import { forbidden, notFound, redirect, unauthorized } from "next/navigation";

import { PhiCmsFlags, PhiCmsRegionType } from "../../constants/phi-cms";
import { hasPhiFlag } from "../../helpers/flags";
import { hasPhiConfigFlag } from "../../helpers/flags";
import type { PhiResolvedCmsAreaPresetTree } from "../../types/cms";
import type { PhiCmsSiteBridge } from "../../types/cms-plugins";
import { PhiCmsShell, PhiShellSkipLink } from "../shell/phi-cms-shell";
import {
  PHI_SHELL_HEADER_MAIN_STACK_PROPERTY,
  PHI_SHELL_HEADER_TOP_EXTENT_PROPERTY,
  PHI_SHELL_HEADER_TOP_STACK_PROPERTY,
  readPhiShellChromePanePixels,
  resolvePhiShellHeaderBottomPaneStickyTop,
  resolvePhiShellHeaderMainStack,
  resolvePhiShellHeaderPaneStickyTop,
  resolvePhiShellHeaderSinglePane,
  type PhiShellChromePaneBand,
} from "../root/phi-shell-chrome-overlay";
import { PhiCmsLayoutRenderer, PhiCmsOverlayRenderer } from "./phi-cms-layout-renderer";
import {
  phiCmsRegionPageScopeIncludes,
  readPhiCmsRegionPageScope,
  readPhiCmsRegionReveal,
  resolvePhiCmsRegionPageScope,
} from "../../helpers/region-page-scope";
import { readPhiCmsRegionOffsetFrom } from "../../helpers/region-offset-from";
import type { PhiCmsRegionKey } from "../../types/cms-presets";

import { hasRenderableRegionRoot } from "./phi-cms-region-helpers";
import { loadPhiCmsAreaRenderControllers, loadPhiCmsAreaRenderScope } from "./phi-cms-area-render-scope";
import { hasPhiCmsRevisionPreview } from "../../server-helpers/cms-root";
import { getPhiSiteBuildId } from "../../server-helpers/site-build-id";
import { performPhiCmsPageRedirect, resolvePhiCmsPageRedirect } from "./phi-cms-page-redirect";
import { rememberPhiAreaRootDoor } from "../../gateway/area-root-door";
import { readPhiSiteReadCacheGeneration } from "../../gateway/site-read-cache";
import { PhiHardForward } from "./phi-hard-forward";
import { guardPhiCmsAreaAccess } from "./phi-cms-area-access-guard";
import { notePhiAccessRefusal, notePhiAccessSuccess } from "../../server-helpers/access-status";
import { warmPhiAreaRootDoor } from "../../server-helpers/area-root-door-warmup";
import {
  resolvePhiUnauthenticatedLoginHref,
} from "../../server-helpers/public-login-route";
import { isPhiCmsGatewayAuthError } from "../../gateway/errors";
import { PhiRuntimeControllerServerHost } from "../runtime/runtime-controller-server-host";
import { PhiRuntimeModuleClientDoors } from "../runtime/runtime-module-client-doors";
import { PhiRuntimeModuleProvider } from "../runtime/runtime-module-context";
import { PhiWidgetFailureAudienceProvider } from "../widgets/shared/widget-failure-audience";
import { canPhiViewerReadWidgetFailures } from "../widgets/shared/widget-failure-staff";
import { PhiModuleIconsProvider } from "../shell/phi-module-icons";
import { collectPhiModuleIconSets } from "../../helpers/module-icons";
import { PhiRuntimeModuleDataProviderHost } from "../runtime/runtime-module-data-provider-host";
import { PhiSignalRuntimePartitionProvider } from "../runtime/runtime-signal-partition";
import { resolvePhiCmsDescriptorCatalog } from "../../plugins/runtime-modules/descriptor-compiler";

/**
 * How much of the Area a Layout draws.
 *
 * `shell` is the ordinary case. `none` is the root of an Area, which draws the Page-owned Regions and
 * nothing around them: it is either a landing page, whose whole point is to arrive without the Area's
 * chrome and its cost, or a redirect, which draws nothing at all. Because that is decided by which
 * branch of the route tree answers rather than by a condition inside one Layout, a client navigation
 * between the two mounts and unmounts the Shell instead of leaving a stale one standing.
 */
export type PhiCmsAreaChrome = "shell" | "none";

export type PhiCmsAreaBoundaryProps = {
  root: string;
  cmsBridge: PhiCmsSiteBridge;
  children: React.ReactNode;
  /**
   * The path to resolve instead of the one that was requested.
   *
   * Only the root error routes pass this. They exist because a refusal by this Layout is caught above it,
   * where no Area is left to render into -- so they rebuild the shell themselves. The requested path is
   * by definition the one that did not resolve, and resolving it again here would refuse a second time.
   * Resolving the error page's own path instead yields the same Area preset and a tree that exists, so
   * the shell renders and the refusal cannot repeat. With it set, this Layout answers neither existence
   * nor canonical form: both were already answered by the render that refused.
   */
  path?: string[];
  /**
   * The Page's segments, for a Layout that is given them.
   *
   * A Layout above the catch-all receives none and derives them from the request; the static route tree
   * reads nothing from the request and places its Layouts inside the catch-all instead. Unlike `path`,
   * this resolves the page that was asked for and answers existence and canonical form as usual.
   */
  pagePath?: string[];
};

export type PhiCmsAreaShellProps = {
  root: string;
  cmsBridge: PhiCmsSiteBridge;
  children: React.ReactNode;
  chrome?: PhiCmsAreaChrome;
  path?: string[];
  /** See `PhiCmsAreaBoundaryProps.pagePath`. */
  pagePath?: string[];
  headerBottom?: React.ReactNode;
  hero?: React.ReactNode;
  siderRight?: React.ReactNode;
  footerTop?: React.ReactNode;
  drawer?: React.ReactNode;
};

export type PhiCmsRootLayoutProps = PhiCmsAreaBoundaryProps & Omit<PhiCmsAreaShellProps, "children">;

function findRegion(tree: PhiResolvedCmsAreaPresetTree, regionType: number) {
  return tree.regions.find((region) => region.regionType === regionType);
}

/** One Header band as the Chrome pane's sticky offset reads it. */
function isPhiRegionConfigHidden(config: unknown): boolean {
  return config != null && typeof config === "object" && (config as { visibility?: unknown }).visibility === "hidden";
}

function readPhiShellChromePaneBand(config: unknown, regionKey?: PhiCmsRegionKey): PhiShellChromePaneBand {
  if (config == null || typeof config !== "object") {
    return null;
  }

  const { flags, offsetTop, size } = config as {
    flags?: unknown;
    offsetTop?: unknown;
    size?: { height?: unknown } | null;
  };
  const height = size?.height;

  return {
    // A bit in the Region's `flags` since S6, as every other reader of it has it.
    sticky: hasPhiFlag(typeof flags === "number" ? flags : 0, PhiCmsFlags.Sticky),
    offsetTop: typeof offsetTop === "string" || typeof offsetTop === "number" ? offsetTop : null,
    height: typeof height === "string" || typeof height === "number" ? height : null,
    // `header_bottom` alone states where its `offsetTop` counts from; a bad value throws, as the Region does.
    ...(regionKey === "header_bottom" ? { offsetFrom: readPhiCmsRegionOffsetFrom(regionKey, config as Record<string, unknown>) } : {}),
  };
}

/**
 * The Area's guards, its providers, and its Overlays.
 *
 * Everything here is true of the Area regardless of which of its Layouts draws the Regions, which is
 * why it sits above them: a client navigation between the root of an Area and a page inside it changes
 * the branch below this one, and remounting the signal partition or the data provider host on that
 * boundary would rebuild state that never changed.
 */
export async function PhiCmsAreaBoundary({
  root,
  cmsBridge,
  children,
  path,
  pagePath,
}: PhiCmsAreaBoundaryProps) {
  let scope: Awaited<ReturnType<typeof loadPhiCmsAreaRenderScope>>;
  // Before the Area is read: a publish in between must not be undone by the root door written below.
  const readGeneration = readPhiSiteReadCacheGeneration();
  try {
    scope = await loadPhiCmsAreaRenderScope({ root, path: path ?? pagePath, cmsBridge });
  } catch (error) {
    if (isPhiCmsGatewayAuthError(error)) {
      if (error.status === 401) {
        // The Area payload itself is gated, so no runtime resolved. A visitor still deserves the sign-in
        // route when one exists; only where none does is a bare refusal the honest answer.
        const login = await resolvePhiUnauthenticatedLoginHref(cmsBridge, root);
        if (login) {
          redirect(login);
        }
        unauthorized();
      }
      forbidden();
    }
    throw error;
  }
  const { rootScope, runtime, runtimeModuleScope, filteredLayoutTree } = scope;
  const { resolvedRoute, request } = rootScope;
  const isRevisionPreview = hasPhiCmsRevisionPreview(request.searchParams);

  if (!path && resolvedRoute.canonicalHref) {
    redirect(resolvedRoute.canonicalHref);
  }

  await guardPhiCmsAreaAccess({
    cmsBridge,
    resolvedRoute,
    viewer: runtime.viewer,
    pathname: request.pathname,
    serverCapabilities: rootScope.requestContext.serverCapabilities,
    isRevisionPreview,
  });

  /**
   * Existence is answered after access, and here rather than in the Page, so the status line can still
   * say so. Deciding in the Page cannot: the shell has flushed by then and Next can only swap the body,
   * which made every unresolvable path answer 200 with the 404 page. Asking before the access guard
   * would be worse still -- a staff Area would report a missing page to anyone not allowed to see it.
   * The resolution is shared with the Page through the request cache, so asking here costs nothing.
   */
  if (!path && !rootScope.resolvedRequest) {
    notePhiAccessRefusal(404);
    notFound();
  }

  /*
   * A forwarding Page is answered here for the same reason, and it matters more.
   *
   * A redirect decided in the Page arrives after the shell has flushed, so Next can only put a
   * client-side redirect into a 200 -- which a browser follows and a crawler files as a page. An Area
   * root that forwards is exactly the case that must not be indexed as a page, so the status line has
   * to say 307. The Page keeps its own copy of this for the client navigation that never re-runs this
   * Layout.
   */
  if (!path && rootScope.resolvedRequest) {
    const pageRedirect = resolvePhiCmsPageRedirect(
      rootScope.resolvedRequest.page.page,
      resolvedRoute.locale,
      request.pathname,
    );
    /*
     * Never onto the path the request already names.
     *
     * This Layout is above the branch split and receives no catch-all segments of its own, so which
     * Page it resolved is derived rather than given. Derived can be wrong -- a partial re-render that
     * does not carry the request path resolves the Area root instead of the Page below it -- and a
     * forward to where the browser already is does not fail, it repeats: the client applies it, asks
     * again, and the same answer comes back. The Page keeps its own copy of this decision and is given
     * its segments, so what is skipped here is only ever a forward that was already satisfied.
     */
    if (pageRedirect) {
      /*
       * Left where the proxy can find it, before it is performed.
       *
       * The next request for this Area's root is then answered with a real 307 before Next's router
       * exists, which is what a client navigation across an Area boundary needs (gateway/area-root-door.ts).
       * Remembering it here rather than in the Page is deliberate: this Layout is what a client
       * navigation re-runs, and the Page below it may never render once this forwards.
       */
      if (
        !isRevisionPreview &&
        request.pathname?.replace(/\/+$/u, "").toLowerCase() === `/${resolvedRoute.area}`
      ) {
        rememberPhiAreaRootDoor(resolvedRoute.area, pageRedirect.href, readGeneration);
      }
      /*
       * A client navigation is handed to the browser; a document request keeps its status line.
       *
       * This branch only runs when the proxy did not answer -- a warm door is a real 307 before any
       * router state exists (gateway/area-root-door.ts). Cold, the two request kinds want opposite
       * things. A `redirect()` serialised into a navigation that also changes the Area is what the
       * router cannot settle, so that case is forwarded by the browser instead
       * (components/cms/phi-hard-forward.tsx). A document request has no router to confuse and does
       * want the 307, because that is how a forwarding root stays out of an index as a page.
       */
      if (request.clientNavigation) {
        return <PhiHardForward href={pageRedirect.href} />;
      }
      notePhiAccessRefusal(pageRedirect.permanent ? 308 : 307);
      performPhiCmsPageRedirect(pageRedirect);
    }
  }

  // Refused, missing and forwarded are all behind us. A Page below may still find its entry missing or
  // forward, and says so itself, over this.
  notePhiAccessSuccess();

  /*
   * Any request in this Area teaches the proxy where the Area's root leads, so the first client
   * navigation into it does not have to be the one that pays (server-helpers/area-root-door-warmup.ts).
   * It answers from data this render already loaded and does nothing once a door is known.
   *
   * Not from a revision preview, here or above: the Area it loaded is then a draft or a reviewed
   * revision, and a door learned from it would forward every visitor for the next half hour to where
   * an unpublished Area points.
   */
  if (!isRevisionPreview) {
    await warmPhiAreaRootDoor({
      area: resolvedRoute.area,
      config: rootScope.resolvedAreaPreset?.preset.config,
      routeTable: rootScope.routeTable,
      runtime,
      catalog: resolvePhiCmsDescriptorCatalog(cmsBridge.runtimeModuleCatalog),
      activeModuleIds: runtimeModuleScope.moduleSet.activeModuleIds,
      readGeneration,
    });
  }

  // After the guards and the forward: a request that is refused or sent elsewhere loads no Controller.
  const areaControllers = await loadPhiCmsAreaRenderControllers({ root, path: path ?? pagePath, cmsBridge });

  /*
   * The Client doors and Controllers of the whole Area: its Overlays, its own `controllerSettings`, what
   * allows only `area`, and what every scope resolves by key. They are here, above both branches, so a
   * navigation between the landing page and a Page keeps them mounted. What only the Header, Footer and
   * Siders use opens and mounts with the shell (`PhiCmsAreaShell`), which the landing page does not draw
   * (`phi-cms-area-shell-use.ts`). A Page opens the doors of its own Modules inside these
   * (`PhiCmsPageRuntimeHosts`).
   */
  const areaControllerSettings = areaControllers.area.controllerSettings;

  return (
    <PhiRuntimeModuleClientDoors moduleIds={areaControllers.area.clientModuleIds}>
    <PhiSignalRuntimePartitionProvider
      id={`area:${runtime.site.key}:${runtime.area}`}
      kind="area"
      context={{ siteKey: runtime.site.key, area: runtime.area }}
    >
      <PhiRuntimeModuleProvider
        moduleIds={[...runtimeModuleScope.moduleSet.activeModuleIds]}
        widgetTypes={[...runtimeModuleScope.moduleSet.widgetDefinitionsByType.keys()]}
        layoutTypes={[...runtimeModuleScope.moduleSet.layoutDefinitionsByType.keys()]}
        dataProviderDescriptors={runtime.area === "builder"
          ? [...runtimeModuleScope.moduleSet.dataProviderDescriptorsByKey.values()]
          : []}
        calendarAdapterDescriptors={[
          ...runtimeModuleScope.moduleSet.calendarAdapterDescriptorsByKey.values(),
        ]}
        paymentCheckoutAdapterDescriptorsById={runtimeModuleScope.moduleSet.paymentCheckoutAdapterDescriptorsById}
        mediaSourceDescriptors={[
          ...runtimeModuleScope.moduleSet.mediaSourceDescriptorsByKey.values(),
        ]}
        videoProviderDescriptors={[
          ...runtimeModuleScope.moduleSet.videoProviderDescriptorsByKey.values(),
        ]}
      >
        {/*
          * The icons the Area's active Modules register, as props like the video providers above: a
          * `module:` icon of a Module that is not active here resolves to nothing.
          */}
        <PhiModuleIconsProvider
          sets={collectPhiModuleIconSets(runtimeModuleScope.moduleSet.moduleDefinitionsById.values())}
        >
          {/*
            * Whether a Widget that fails on this live page says so: to Staff, from the viewer this render
            * already resolved, and to nobody else (components/widgets/shared/widget-failure.tsx).
            */}
          <PhiWidgetFailureAudienceProvider staff={canPhiViewerReadWidgetFailures(runtime.viewer)}>
            <PhiRuntimeModuleDataProviderHost
              providerKeys={[...scope.runtimeRegistry.dataProviderDescriptorsByKey.keys()]}
            >
              {areaControllerSettings.length > 0 ? (
                <PhiRuntimeControllerServerHost
                  controllers={areaControllerSettings}
                  runtime={runtime}
                  registry={areaControllers.controllerDefinitionsByType}
                  controllerModuleIdsByType={runtimeModuleScope.moduleSet.ownerModuleIdByControllerType}
                  runtimeModuleCatalog={scope.runtimeRegistry.runtimeModuleCatalog}
                  serverCapabilities={scope.runtimeRegistry.serverCapabilities}
                />
              ) : null}
              {children}
              {filteredLayoutTree ? (
                <PhiCmsOverlayRenderer
                  tree={filteredLayoutTree}
                  runtime={runtime}
                  registry={scope.runtimeRegistry}
                  signalScope="area"
                  deferredOrigin={{
                    area: runtime.area,
                    root,
                    path: path ?? pagePath ?? null,
                    // The build this page belongs to; an instance on another answers it with nothing rendered.
                    build: getPhiSiteBuildId(),
                  }}
                />
              ) : null}
            </PhiRuntimeModuleDataProviderHost>
          </PhiWidgetFailureAudienceProvider>
        </PhiModuleIconsProvider>
      </PhiRuntimeModuleProvider>
    </PhiSignalRuntimePartitionProvider>
    </PhiRuntimeModuleClientDoors>
  );
}

/**
 * The Area-owned Regions around a Page, or nothing but the grid they share.
 *
 * With `chrome: "none"` the five Area-owned Regions are not drawn and not resolved -- their Widgets,
 * their chunks and the Navigation surfaces they carry never enter the response. The Page-owned slots
 * still render, because a landing page is a page like any other.
 *
 * It refuses nothing: a gated Area throws inside the boundary above, which answers 401 or 403 while
 * this returns the Page bare rather than racing it to a different error. A missing page is returned
 * bare the same way, while the boundary answers 404.
 */
/** The skip link's words in the reader's language; imported lazily, as the passes here are: translating is `server-only`. */
async function translatePhiShellSkipLinkLabel(locale: string) {
  const { trGlobalForLocale, PHI_TR_CTX_WEB_UI_LABEL } = await import("../../server-helpers/translate");
  return trGlobalForLocale(locale, "Skip to content", 0, PHI_TR_CTX_WEB_UI_LABEL);
}

export async function PhiCmsAreaShell({
  root,
  cmsBridge,
  children,
  chrome = "shell",
  path,
  pagePath,
  headerBottom,
  hero,
  siderRight,
  footerTop,
  drawer,
}: PhiCmsAreaShellProps) {
  const slots = { headerBottom, hero, siderRight, footerTop, drawer };

  if (chrome === "none") {
    return <PhiCmsShell content={children} {...slots} />;
  }

  let scope: Awaited<ReturnType<typeof loadPhiCmsAreaRenderScope>>;
  try {
    scope = await loadPhiCmsAreaRenderScope({ root, path: path ?? pagePath, cmsBridge });
  } catch (error) {
    if (isPhiCmsGatewayAuthError(error)) {
      return <PhiCmsShell content={children} {...slots} />;
    }
    throw error;
  }
  const { runtime, filteredLayoutTree, runtimeRegistry } = scope;

  /*
   * A page that does not exist gets no chrome either. Next renders this Layout beside the boundary
   * above rather than after it, so by the time the boundary answers 404 the Header and Footer would
   * already have asked for their Navigation and the account Widget for its manifest -- three calls to
   * Core for a response that never shows them. The resolution is the boundary's own, from the request
   * cache, so the two cannot disagree about it.
   */
  if (!path && !scope.rootScope.resolvedRequest) {
    return <PhiCmsShell content={children} {...slots} />;
  }

  const headerTopRegion = filteredLayoutTree ? findRegion(filteredLayoutTree, PhiCmsRegionType.HeaderTop) : null;
  const headerMainRegion = filteredLayoutTree ? findRegion(filteredLayoutTree, PhiCmsRegionType.HeaderMain) : null;
  const siderLeftRegion = filteredLayoutTree ? findRegion(filteredLayoutTree, PhiCmsRegionType.SiderLeft) : null;
  const footerMainRegion = filteredLayoutTree ? findRegion(filteredLayoutTree, PhiCmsRegionType.Footer) : null;
  const footerBottomRegion = filteredLayoutTree ? findRegion(filteredLayoutTree, PhiCmsRegionType.FooterBottom) : null;
  const hasRenderableHeaderTop = headerTopRegion
    ? hasRenderableRegionRoot(filteredLayoutTree!, headerTopRegion.rootLayoutNodeId)
    : false;
  const hasRenderableHeaderMain = headerMainRegion
    ? hasRenderableRegionRoot(filteredLayoutTree!, headerMainRegion.rootLayoutNodeId)
    : false;
  const hasRenderableSiderLeft = siderLeftRegion
    ? hasRenderableRegionRoot(filteredLayoutTree!, siderLeftRegion.rootLayoutNodeId)
    : false;
  const hasRenderableFooterMain = footerMainRegion
    ? hasRenderableRegionRoot(filteredLayoutTree!, footerMainRegion.rootLayoutNodeId)
    : false;
  const hasRenderableFooterBottom = footerBottomRegion
    ? hasRenderableRegionRoot(filteredLayoutTree!, footerBottomRegion.rootLayoutNodeId)
    : false;

  /*
   * Where the Header pane sticks (SHELL.md). Only the bands above the first sticky one matter, and the
   * Area resolves those two; the Page-owned `header_bottom` never arrives here as a config, so a Header
   * whose only sticky band is that one resolves to no sticking rather than to a guess.
   */
  /*
   * A `header_top` with a Page scope or a reveal is decided in the browser, and tells the Shell the room
   * it holds (SHELL.md "Region visibility per Page"). The server answers for the Page it renders, so the
   * first paint is already right; the browser keeps it right after every link and every scroll.
   */
  const storedHeaderTopScope = hasRenderableHeaderTop
    ? readPhiCmsRegionPageScope("header_top", headerTopRegion?.config)
    : null;
  // Resolved in the render's own batch of link targets, which the Region renderer asks for too.
  const headerTopScope = storedHeaderTopScope == null ? null : resolvePhiCmsRegionPageScope(
    storedHeaderTopScope,
    // Imported here, as the Layout renderer imports it: the pass is `server-only`, this module is not.
    await (await import("../../server-helpers/cms-link-targets")).resolvePhiCmsTreeLinkTargets(filteredLayoutTree!, runtime),
    runtime.site.availableLocales.map((option) => option.code),
  );
  const headerTopReveal = hasRenderableHeaderTop ? readPhiCmsRegionReveal("header_top", headerTopRegion?.config) : "always";
  const headerTopBehaviour = headerTopScope != null || headerTopReveal !== "always"
    ? { scoped: headerTopScope != null, reveal: headerTopReveal }
    : null;
  const headerTopBand = hasRenderableHeaderTop ? readPhiShellChromePaneBand(headerTopRegion?.config) : null;
  const headerTopExtent = headerTopBehaviour != null &&
    headerTopReveal !== "hover" &&
    phiCmsRegionPageScopeIncludes(headerTopScope, runtime.page?.path ?? "/")
    ? readPhiShellChromePanePixels(headerTopBand?.height) ?? 0
    : 0;
  const headerTopRoom = {
    extent: headerTopExtent,
    stack: headerTopReveal === "scroll-up" ? headerTopExtent : 0,
  };
  /*
   * The room the two Area bands hold, where their configs state a height: what a Hero stands behind on
   * the first paint (`styles/shell.css`, "Hero at the top"). A `header_top` the browser decides holds
   * what it was just resolved to hold.
   */
  const headerTopBandRoom = !hasRenderableHeaderTop
    ? 0
    : headerTopBehaviour != null
      ? headerTopRoom.extent
      : readPhiShellChromePanePixels(headerTopBand?.height);
  const headerMainBandRoom = hasRenderableHeaderMain
    ? readPhiShellChromePanePixels(readPhiShellChromePaneBand(headerMainRegion?.config)?.height)
    : 0;
  /*
   * The Page's own `header_bottom` where it states a height, so a Hero's words start below it on the first
   * paint too; a band sized by its content is the browser's to measure.
   */
  const resolvedPage = scope.rootScope.resolvedRequest?.page;
  const pageHeaderBottom = resolvedPage?.regions.find((region) => region.regionType === PhiCmsRegionType.HeaderBottom);
  const headerBottomBandRoom = !resolvedPage
    ? null
    : pageHeaderBottom
      ? readPhiShellChromePanePixels(readPhiShellChromePaneBand(pageHeaderBottom.config)?.height)
      : 0;
  const headerBandRoom = {
    ...(headerTopBandRoom == null ? {} : { "--phi-shell-band-top": `${headerTopBandRoom}px` }),
    ...(headerMainBandRoom == null ? {} : { "--phi-shell-band-main": `${headerMainBandRoom}px` }),
    ...(headerBottomBandRoom == null ? {} : { "--phi-shell-band-bottom": `${headerBottomBandRoom}px` }),
  } as Record<`--phi-shell-band-${string}`, string>;
  const headerMainBand = hasRenderableHeaderMain && !isPhiRegionConfigHidden(headerMainRegion?.config)
    ? readPhiShellChromePaneBand(headerMainRegion?.config)
    : null;
  // What the Page-owned `header_bottom` stands under (SHELL.md "Header bands"); written for first paint.
  const headerMainStack = resolvePhiShellHeaderMainStack(headerMainBand);
  const headerBottomPaneStickyTop = pageHeaderBottom && !isPhiRegionConfigHidden(pageHeaderBottom.config)
    ? resolvePhiShellHeaderBottomPaneStickyTop(readPhiShellChromePaneBand(pageHeaderBottom.config, "header_bottom"))
    : null;
  const headerPaneMainBand = hasRenderableHeaderMain ? readPhiShellChromePaneBand(headerMainRegion?.config) : null;
  const headerBottomBand = pageHeaderBottom && !isPhiRegionConfigHidden(pageHeaderBottom.config)
    ? readPhiShellChromePaneBand(pageHeaderBottom.config, "header_bottom")
    : null;
  // Without a left Sider one Header pane can span all three bands, where the bands' stickiness allows it.
  const headerSinglePane = resolvePhiShellHeaderSinglePane(
    headerTopBand,
    headerPaneMainBand,
    headerBottomBand,
    headerTopBehaviour,
    headerTopRoom,
  );
  const headerPaneSpansBottom = headerSinglePane.single && headerBottomBand != null;
  const headerPaneStickyTop = headerPaneSpansBottom
    ? headerSinglePane.stickyTop
    : resolvePhiShellHeaderPaneStickyTop(headerTopBand, headerPaneMainBand, headerTopBehaviour, headerTopRoom);

  /*
   * What only the Regions drawn here use: their Modules' Client doors and the `area` Controllers they run
   * for every Page in the shell. Here rather than in the boundary, so the landing page, which draws no
   * shell, loads neither; a navigation from it to a Page mounts the shell, and these with it.
   */
  const { shell: shellUse, controllerDefinitionsByType } = await loadPhiCmsAreaRenderControllers({
    root,
    path: path ?? pagePath,
    cmsBridge,
  });

  /*
   * The skip link (SHELL.md "Skip link", WCAG 2.4.1): the first thing Tab reaches on a Page whose content
   * stands behind a Header or beside a Sider, out of sight until it has focus. Drawn here rather than by
   * the Shell, because only the Area knows the reader's language; the Shell's `<main>` is its target.
   */
  const hasChromeBeforeContent = hasRenderableHeaderTop || hasRenderableHeaderMain || hasRenderableSiderLeft ||
    headerBottom != null;
  const skipLinkLabel = hasChromeBeforeContent ? await translatePhiShellSkipLinkLabel(runtime.locale.current) : null;

  return (
    <PhiRuntimeModuleClientDoors moduleIds={shellUse.clientModuleIds}>
    {skipLinkLabel ? <PhiShellSkipLink label={skipLinkLabel} /> : null}
    {shellUse.controllerSettings.length > 0 ? (
      <PhiRuntimeControllerServerHost
        controllers={shellUse.controllerSettings}
        runtime={runtime}
        registry={controllerDefinitionsByType}
        controllerModuleIdsByType={scope.runtimeModuleScope.moduleSet.ownerModuleIdByControllerType}
        runtimeModuleCatalog={runtimeRegistry.runtimeModuleCatalog}
        serverCapabilities={runtimeRegistry.serverCapabilities}
      />
    ) : null}
    <PhiCmsShell
      content={children}
      headerPaneStickyTop={headerPaneStickyTop}
      headerBottomPaneStickyTop={headerBottomPaneStickyTop}
      headerPaneSpansBottom={headerPaneSpansBottom}
      headerBandRoom={headerBandRoom}
      headerTopRoom={headerTopBehaviour == null ? undefined : {
        [PHI_SHELL_HEADER_TOP_EXTENT_PROPERTY]: `${headerTopRoom.extent}px`,
        [PHI_SHELL_HEADER_TOP_STACK_PROPERTY]: `${headerTopRoom.stack}px`,
      }}
      headerMainRoom={headerMainStack > 0 ? { [PHI_SHELL_HEADER_MAIN_STACK_PROPERTY]: `${headerMainStack}px` } : undefined}
      headerTop={hasRenderableHeaderTop ? (
        <PhiCmsLayoutRenderer
          tree={filteredLayoutTree!}
          runtime={runtime}
          regionClassName="phi-shell-region header_top"
          regionTypes={[PhiCmsRegionType.HeaderTop]}
          registry={runtimeRegistry}
        />
      ) : undefined}
      headerMain={hasRenderableHeaderMain ? (
        <PhiCmsLayoutRenderer
          tree={filteredLayoutTree!}
          runtime={runtime}
          regionClassName="phi-shell-region header_main"
          regionTypes={[PhiCmsRegionType.HeaderMain]}
          registry={runtimeRegistry}
        />
      ) : undefined}
      headerBottom={headerBottom}
      hero={hero}
      siderLeft={hasRenderableSiderLeft ? (
        <PhiCmsLayoutRenderer
          tree={filteredLayoutTree!}
          runtime={runtime}
          regionClassName="sider_left"
          regionTypes={[PhiCmsRegionType.SiderLeft]}
          stackGap={0}
          registry={runtimeRegistry}
        />
      ) : undefined}
      siderRight={siderRight}
      siderLeftFullHeight={hasPhiConfigFlag(siderLeftRegion?.config, PhiCmsFlags.FullHeight) && hasRenderableSiderLeft}
      siderLeftMobileDrawer={hasRenderableSiderLeft && !hasPhiConfigFlag(siderLeftRegion?.config, PhiCmsFlags.MobileColumn)}
      footerTop={footerTop}
      drawer={drawer}
      footerMain={hasRenderableFooterMain ? (
        <PhiCmsLayoutRenderer
          tree={filteredLayoutTree!}
          runtime={runtime}
          regionClassName="phi-shell-region footer_main"
          regionTypes={[PhiCmsRegionType.Footer]}
          registry={runtimeRegistry}
        />
      ) : undefined}
      footerBottom={hasRenderableFooterBottom ? (
        <PhiCmsLayoutRenderer
          tree={filteredLayoutTree!}
          runtime={runtime}
          regionClassName="phi-shell-region footer_bottom"
          regionTypes={[PhiCmsRegionType.FooterBottom]}
          registry={runtimeRegistry}
        />
      ) : undefined}
    />
    </PhiRuntimeModuleClientDoors>
  );
}

/**
 * Boundary and Shell in one component, for a caller that is not a pair of Layouts.
 *
 * The root error routes are the case: they run above every Area Layout, so there is no branch left to
 * split across and they rebuild the whole Area themselves.
 */
export async function PhiCmsRootLayout({
  root,
  cmsBridge,
  children,
  path,
  chrome,
  headerBottom,
  hero,
  siderRight,
  footerTop,
  drawer,
}: PhiCmsRootLayoutProps) {
  return (
    <PhiCmsAreaBoundary root={root} cmsBridge={cmsBridge} path={path}>
      <PhiCmsAreaShell
        root={root}
        cmsBridge={cmsBridge}
        chrome={chrome}
        path={path}
        headerBottom={headerBottom}
        hero={hero}
        siderRight={siderRight}
        footerTop={footerTop}
        drawer={drawer}
      >
        {children}
      </PhiCmsAreaShell>
    </PhiCmsAreaBoundary>
  );
}
