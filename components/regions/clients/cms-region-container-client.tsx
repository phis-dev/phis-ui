"use client";

import type { CSSProperties, ReactElement, ReactNode } from "react";
import { useCallback, useRef, useState } from "react";

import { PhiButtonControl } from "../../controls/phi-button-control";
import { PhiSurfaceGroundLayer } from "../../surface/phi-surface-ground";
import { PhiSurfaceTone } from "../../surface/phi-surface-tone";
import { resolvePhiShellRegionZIndex } from "../../../helpers/shell-region-style";
import { hasPhiFlag } from "../../../helpers/flags";
import { PhiCmsFlags } from "../../../constants/phi-cms";
import type { PhiCmsRegionConfig, PhiCmsRegionKey } from "../../../types";

import { PhiBackgroundMotionLayer } from "../../cms/clients/phi-background-motion-layer-lazy";
import type {
  PhiRenderableBlockRuntimeContext,
  PhiSignalScope,
} from "../../../types";
import { PhiIcon } from "../../shell/phi-icon";
import { PhiSiderContextProvider } from "../presets/clients/sider-context";
import { resolveRenderableBlockViewportEffects } from "../../../helpers/renderable-block-effects";
import {
  createPhiRenderableBlockReceiver,
  usePhiRenderableBlockRuntime,
} from "../../runtime/renderable-block-runtime";
import { usePhiConfig } from "../../root/phi-config-provider";
import { PhiEffectsReadyTrigger } from "../../../plugins/runtime/phi-effects-ready-trigger";
import { PhiSlotChildEffectsVisibilityObserver } from "../../../plugins/runtime/phi-slot-child-effects-visibility-observer";
import { PhiSlotChildViewportEffectsObserver } from "../../../plugins/runtime/phi-slot-child-viewport-effects-observer";
import { PhiFlexControl } from "../../controls/phi-flex-control";
import {
  phiCmsRegionFooterSticks,
  phiCmsRegionSiderSticks,
  resolvePhiCmsRegionShell,
  type PhiCmsRegionShellTheme,
} from "../phi-cms-region-shell";
import { usePhiShellStickyTop } from "../../shell/use-phi-shell-sticky-top";
import { usePhiShellStickyBottom } from "../../shell/use-phi-shell-sticky-bottom";
import { usePhiShellHeaderBands } from "../../shell/use-phi-shell-header-bands";
import { usePhiVisualAnchor } from "../../runtime/runtime-visual-anchors";
import { usePhiPathname } from "../../runtime/use-phi-pathname";
import { stripLocaleAndAreaFromPathname } from "../../../helpers/locale";
import { phiCmsRegionPageScopeIncludes, readPhiCmsRegionReveal } from "../../../helpers/region-page-scope";
import type { PhiCmsPageBandFrame, PhiCmsResolvedRegionPageScope } from "../../../types/cms-presets";
import { PhiSiderCollapseBarBrand, type PhiSiderCollapseBarBrandData } from "./sider-collapse-bar-brand";
import { usePhiRegionRevealed, usePhiShellHeaderTopRoom } from "./use-phi-region-reveal";

type PhiCmsRegionContainerClientProps = {
  children: ReactNode;
  className?: string;
  regionKey: PhiCmsRegionKey;
  /** A Sider's name as a landmark (`PhiCmsRegionShellInput.landmarkLabel`). */
  landmarkLabel?: string;
  config?: PhiCmsRegionConfig;
  shellTheme?: PhiCmsRegionShellTheme;
  style?: CSSProperties;
  regionType?: number;
  previewMode?: boolean;
  runtime: Pick<
    PhiRenderableBlockRuntimeContext,
    "siteKey" | "publicUrl" | "defaultLang" | "area" | "pageKey"
  >;
  routeScope: Extract<PhiSignalScope, "area" | "page">;
  /** The Pages this Region stands on, as the server resolved them for this render. */
  pageScope?: PhiCmsResolvedRegionPageScope | null;
  /** The Site's locales, handed over only where the Region has a Page scope to ask. */
  availableLocales?: string[];
  /** The Brand the collapse bar shows at its start, resolved by the Server; absent where the Region states none. */
  collapseBarBrand?: PhiSiderCollapseBarBrandData;
  /** Whether the Region's top Layout paints a ground of its own (`phiCmsRegionRootLayoutPaintsGround`). */
  rootPaintsGround?: boolean;
  /** Whether the Region's top Layout names a value per profile (`phiBlockGeometryQueriesRoom`). */
  rootQueriesRoom?: boolean;
  /** The frame a Page band is drawn with, resolved by the server (`PhiCmsRegionShellInput.bandFrame`). */
  bandFrame?: PhiCmsPageBandFrame | null;
};

/**
 * A Region that stays alive after it has rendered: it takes signals, runs effects, collapses, or moves
 * its Background. What it draws comes from the Region-shell resolver it shares with the static renderer,
 * fed with the config merged with the live runtime state and painted in the live colour mode. What is
 * left here is what only a live Region has.
 */
export function PhiCmsRegionContainerClient({
  children,
  className,
  regionKey,
  landmarkLabel,
  config: initialConfig,
  shellTheme,
  style,
  regionType,
  previewMode = false,
  runtime,
  routeScope,
  pageScope: resolvedPageScope = null,
  availableLocales,
  collapseBarBrand,
  rootPaintsGround = false,
  rootQueriesRoom = false,
  bandFrame = null,
}: PhiCmsRegionContainerClientProps) {
  const { mode: liveThemeMode, token } = usePhiConfig();
  const receiver = createPhiRenderableBlockReceiver("region", regionKey);
  const anchorRef = usePhiVisualAnchor<HTMLElement>(receiver);
  const elementRef = useRef<HTMLElement | null>(null);
  const placeholderRef = useRef<HTMLSpanElement | null>(null);
  const setElementRef = useCallback((element: HTMLElement | null) => {
    elementRef.current = element;
    anchorRef(element);
  }, [anchorRef]);
  /*
   * The Page scope and the reveal (SHELL.md "Region visibility per Page"), both asked here because the
   * Shell Layout is not rendered again when the visitor follows a link inside a dynamic Area.
   */
  const pathname = usePhiPathname();
  const pageScope = previewMode ? null : resolvedPageScope;
  const inScope = phiCmsRegionPageScopeIncludes(
    pageScope,
    pageScope == null ? "/" : stripLocaleAndAreaFromPathname(pathname, { availableLocales }),
  );
  const reveal = previewMode ? "always" : readPhiCmsRegionReveal(regionKey, initialConfig);
  const revealed = usePhiRegionRevealed(reveal);
  const blockRuntime = usePhiRenderableBlockRuntime({
    blockId: null,
    receiver,
    signalScope: routeScope,
    visibility: initialConfig?.visibility,
    enabled: initialConfig?.enabled,
    zIndex:
      initialConfig?.zIndex ??
      resolvePhiShellRegionZIndex(regionKey, hasPhiFlag(initialConfig?.flags, PhiCmsFlags.FullHeight)),
    opacity: initialConfig?.opacity,
    size: initialConfig?.size,
    minSize: initialConfig?.minSize,
    maxSize: initialConfig?.maxSize,
    collapsedSizeHint: initialConfig?.collapsedSizeHint,
    surface: initialConfig?.surface ?? undefined,
    effects: initialConfig?.effects,
    runtime: {
      ...runtime,
      area: runtime.area,
      regionKey,
    },
  });
  const resolvedVisibility = blockRuntime.state.visibility ?? "visible";
  const config: PhiCmsRegionConfig = {
    ...(initialConfig ?? {}),
    visibility: resolvedVisibility,
    /*
     * The stored widths unless a Signal has said otherwise. The block runtime does not carry them, so
     * taking its answer alone dropped them for every Region that renders here.
     */
    viewportFlags: blockRuntime.state.viewportFlags ?? initialConfig?.viewportFlags,
    enabled: blockRuntime.state.enabled ?? true,
    size:
      resolvedVisibility === "collapsed"
        ? blockRuntime.state.collapsedSizeHint ?? blockRuntime.state.size
        : blockRuntime.state.size,
    minSize: blockRuntime.state.minSize,
    maxSize: blockRuntime.state.maxSize,
    collapsedSizeHint: blockRuntime.state.collapsedSizeHint,
    zIndex: blockRuntime.state.zIndex,
    opacity: blockRuntime.state.opacity,
    effects: blockRuntime.state.effects,
    // The Surface as it stands now: the stored one with whatever Signals have set for its parts.
    surface: blockRuntime.state.surface ?? null,
  };
  const [collapsed, setCollapsed] = useState(false);
  usePhiShellHeaderTopRoom({
    active: regionKey === "header_top" && (pageScope != null || reveal !== "always"),
    present: inScope && resolvedVisibility !== "hidden",
    reveal,
    revealed,
    elementRef,
    placeholderRef,
  });
  usePhiShellStickyTop({
    active: !previewMode && inScope && phiCmsRegionSiderSticks(regionKey, initialConfig),
    elementRef,
  });
  usePhiShellStickyBottom({
    active: !previewMode && inScope && resolvedVisibility !== "hidden" && phiCmsRegionFooterSticks(regionKey, initialConfig),
    elementRef,
  });
  usePhiShellHeaderBands({
    active: !previewMode && inScope && regionKey === "hero",
    elementRef,
  });

  /*
   * Off this Page, the Region leaves a hidden marker rather than nothing: `header_top` still has to tell
   * the Shell it holds no room, and it finds the Shell from here.
   */
  if (!inScope) {
    return <span ref={placeholderRef} hidden data-phi-region-key={regionKey} data-phi-region-out-of-scope="true" />;
  }

  const shell = resolvePhiCmsRegionShell({
    regionKey,
    landmarkLabel,
    config,
    shellTheme,
    paint: {
      kind: "live",
      mode: liveThemeMode,
      tokens: {
        colorBgElevated: token.colorBgElevated,
        colorBgContainer: token.colorBgContainer,
        colorBgSpotlight: token.colorBgSpotlight,
        colorTextLightSolid: token.colorTextLightSolid,
        colorText: token.colorText,
      },
    },
    animatesBackground: true,
    previewMode,
    regionType,
    className,
    style,
    rootPaintsGround,
    rootQueriesRoom,
    bandFrame,
  });
  if (shell == null) {
    return null;
  }

  const effectsTrigger = shell.attributes["data-phi-effects-trigger"];
  const viewportEffects = resolveRenderableBlockViewportEffects(shell.effectsConfig);
  const attributes = {
    ...shell.attributes,
    "data-phi-effects-state":
      blockRuntime.state.effectsState ?? shell.attributes["data-phi-effects-state"],
    "data-phi-region-revealed": revealed == null || reveal === "always" ? undefined : String(revealed),
  };
  /*
   * The strip along the top edge a `hover` band is found by. It hangs below the band, so while the band
   * is away it lies along the top of the viewport, and the pointer on it is the pointer on the band.
   */
  const revealZone = reveal === "hover"
    ? <span aria-hidden className="phi-cms-region-reveal-zone" />
    : null;
  const backgroundMotionLayer = shell.animatesBackground && shell.backgroundConfig != null
    ? <PhiBackgroundMotionLayer config={shell.backgroundConfig} />
    : <PhiSurfaceGroundLayer ground={shell.ground} />;
  const effectObservers = (
    <>
      {effectsTrigger === "on_visible" ? (
        <PhiSlotChildEffectsVisibilityObserver
          once={shell.attributes["data-phi-effects-once"] !== "false"}
        />
      ) : null}
      {effectsTrigger === "on_ready" ? <PhiEffectsReadyTrigger /> : null}
      {viewportEffects.length > 0 ? (
        <PhiSlotChildViewportEffectsObserver effects={viewportEffects} />
      ) : null}
    </>
  );

  const withTone = (element: ReactElement) =>
    shell.tone ? <PhiSurfaceTone tone={shell.tone}>{element}</PhiSurfaceTone> : element;

  if (shell.family !== "sider") {
    const Element = shell.element as "header" | "footer" | "div";
    return withTone(
      <Element {...attributes} ref={setElementRef} style={shell.style}>
        {backgroundMotionLayer}
        <div className={shell.contentClassName} {...shell.contentAttributes} style={shell.contentStyle}>
          <PhiSurfaceGroundLayer ground={shell.frameGround} />
          {shell.frameTone ? <PhiSurfaceTone tone={shell.frameTone}>{children}</PhiSurfaceTone> : children}
        </div>
        {revealZone}
        {effectObservers}
      </Element>,
    );
  }

  const isRightSider = regionKey === "sider_right";
  const collapsible = hasPhiFlag(config.flags, PhiCmsFlags.Collapsible);
  const isFullHeight = hasPhiFlag(config.flags, PhiCmsFlags.FullHeight);
  const isCollapsed = collapsible && collapsed;
  const collapsedWidth = shell.siderCollapsedWidth;
  const collapseIcon = typeof config.collapseIcon === "string" ? config.collapseIcon : undefined;
  const contentTransform = isCollapsed
    ? `translate3d(${isRightSider ? "6px" : "-6px"}, 0, 0) scale(0.995)`
    : "translate3d(0, 0, 0) scale(1)";

  return withTone(
    <aside
      {...attributes}
      ref={setElementRef}
      data-phi-sider-collapsed={isCollapsed ? "true" : undefined}
      style={{
        transition:
          "width 180ms ease, min-width 180ms ease, max-width 180ms ease, flex-basis 180ms ease",
        ...shell.style,
        /*
         * The inner column below is a flex column that fills the Sider, and only a full-height Sider has
         * a height for it to fill; the static renderer has no such column and needs neither.
         */
        ...(isFullHeight ? { display: "flex", flexDirection: "column" } : {}),
        // A collapsed Sider is its collapsed width, whatever bounds the expanded one states.
        ...(isCollapsed
          ? { width: collapsedWidth, minWidth: collapsedWidth, maxWidth: collapsedWidth }
          : {}),
      }}
    >
      {backgroundMotionLayer}
      <PhiSiderContextProvider value={{ collapsed: isCollapsed, collapsedWidth }}>
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            flex: "1 1 auto",
            width: "100%",
            height: "100%",
            minWidth: 0,
            minHeight: 0,
          }}
        >
          {collapsible ? (
            <PhiFlexControl
              // Hidden where the Sider is a phone's drawer (`styles/shell.css`): a drawer does not fold.
              className="phi-sider-collapse-bar"
              align="center"
              justify={collapsed ? "center" : isRightSider ? "flex-end" : "flex-start"}
              style={{
                minHeight: collapsedWidth,
                paddingTop: 0,
                paddingInline: collapsed ? 0 : token.paddingXS,
                // A Brand states its own distance from the start edge: the bar keeps padding only at its end.
                ...(collapseBarBrand && !collapsed ? { paddingInlineStart: 0 } : {}),
                paddingBottom: 0,
                borderBottom: shell.borderLine,
                zIndex: 1,
              }}
            >
              {/*
                * The Brand at the bar's start, the button at its end. A collapsed Sider does not mount it:
                * nothing of it stays focusable, and it takes no room while the width runs.
                */}
              {collapseBarBrand && !collapsed ? (
                <PhiSiderCollapseBarBrand brand={collapseBarBrand} interactive={!previewMode} />
              ) : null}
              <PhiButtonControl
                className="phi-sider-collapse-button"
                type="text"
                ariaLabel={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                icon={
                  collapseIcon ? (
                    <PhiIcon name={collapseIcon} />
                  ) : isRightSider ? (
                    collapsed ? <PhiIcon name="menu-fold" size="inherit" /> : <PhiIcon name="menu-unfold" size="inherit" />
                  ) : collapsed ? (
                    <PhiIcon name="menu-unfold" size="inherit" />
                  ) : (
                    <PhiIcon name="menu-fold" size="inherit" />
                  )
                }
                style={{
                  minWidth: collapsedWidth,
                  height: collapsedWidth,
                  paddingInline: 0,
                  color: liveThemeMode === "dark" ? token.colorTextLightSolid : token.colorTextSecondary,
                }}
                onClick={() => setCollapsed((value) => !value)}
              />
            </PhiFlexControl>
          ) : null}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: "100%",
              minWidth: 0,
              flex: "1 1 auto",
              minHeight: 0,
            }}
          >
            <div
              className="phi-cms-region-shell__content"
              {...shell.contentAttributes}
              style={{
                ...shell.contentStyle,
                transition: collapsible
                  ? "opacity 180ms ease"
                  : "transform 220ms cubic-bezier(0.2, 0, 0, 1), opacity 180ms ease",
                transform: collapsible ? "none" : contentTransform,
                transformOrigin: isRightSider ? "top right" : "top left",
                opacity: isCollapsed ? 0.985 : 1,
                willChange: collapsible ? "opacity" : "transform, opacity",
              }}
            >
              {children}
            </div>
          </div>
        </div>
      </PhiSiderContextProvider>
      {effectObservers}
    </aside>,
  );
}
