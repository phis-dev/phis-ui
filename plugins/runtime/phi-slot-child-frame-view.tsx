import type {
  CSSProperties,
  MouseEventHandler,
  PointerEventHandler,
  ReactNode,
  Ref,
} from "react";

import type {
  PhiRenderableBlock,
  PhiSlotSizePolicy,
  PhiCmsInstanceId,
} from "../../types";
import type { PhiSurfacePolicy } from "../../types/surface";
import {
  resolveRenderableBlockEffectsAttributes,
  resolveRenderableBlockEffectsStyle,
  resolveRenderableBlockStaticEffectsStyle,
  resolveRenderableBlockViewportEffects,
} from "../../helpers/renderable-block-effects";
import { phiSurfaceDrawsChrome, resolvePhiSurfaceStyle } from "../../helpers/surface-style";
import { PHI_LAYOUT_SURFACE_RADIUS } from "../../components/layouts/phi-layout-contract";
import { PhiSurfaceGroundLayer } from "../../components/surface/phi-surface-ground";
import { PhiSurfaceTone } from "../../components/surface/phi-surface-tone";
import {
  buildPhiSlotChildClassName,
  buildPhiSlotChildDataAttributes,
  phiSlotChildStatesMinWidth,
  resolvePhiSlotChildContentMinimum,
  resolvePhiEffectiveSlotSizePolicy,
  resolvePhiSlotChildBaseStyle,
  resolvePhiSlotChildExplicitAxes,
  resolvePhiSlotChildProfileStyle,
  resolvePhiSlotChildSizeConstraints,
  resolvePhiSlotChildSizeStyle,
  resolvePhiSlotSizePolicy,
  type PhiSlotChildKind,
} from "./slot-size-policy";
import { resolvePhiRenderableBlockGeometry } from "../../types/renderable-block-geometry";
import type { PhiRenderableBlockReceiver } from "../../components/runtime/renderable-block-runtime";
import { joinPhiClassNames } from "../../helpers/class-names";
import {
  omitPhiBlockProfiledDeclarations,
  PHI_BLOCK_PROFILED_ATTRIBUTE,
} from "../../helpers/block-geometry-profiles";

export type PhiSlotChildFrameViewProps = {
  kind: PhiSlotChildKind;
  slotSizePolicy?: PhiSlotSizePolicy | null;
  /**
   * Who draws a Widget's Surface, from its plugin; the frame draws it only under `frame`, the answer
   * when nothing is said. A Layout's frame never draws one -- the Layout draws its own.
   */
  surfacePolicy?: PhiSurfacePolicy | null;
  blockId?: PhiCmsInstanceId | null;
  receiver?: PhiRenderableBlockReceiver | null;
  config?: Partial<PhiRenderableBlock> | null;
  explicitInlineSize?: boolean;
  explicitBlockSize?: boolean;
  disableEffects?: boolean;
  effectsState?: "idle" | "running";
  className?: string;
  style?: CSSProperties;
  builderWidgetTitle?: string | null;
  builderWidgetSelected?: boolean;
  builderWidgetPopupOpen?: boolean;
  onClick?: MouseEventHandler<HTMLDivElement>;
  onClickCapture?: MouseEventHandler<HTMLDivElement>;
  onPointerLeave?: PointerEventHandler<HTMLDivElement>;
  /** The live frame's element, for its visual anchor; the static frame has none to register. */
  anchorRef?: Ref<HTMLDivElement>;
  children: ReactNode;
};

export function requiresPhiSlotChildEffectsObserver(
  config: Partial<PhiRenderableBlock> | null | undefined,
  disableEffects = false,
) {
  if (disableEffects) {
    return false;
  }
  const effectsAttributes = resolveRenderableBlockEffectsAttributes(config);
  const trigger = effectsAttributes?.["data-phi-effects-trigger"];
  return (
    trigger === "on_visible" ||
    trigger === "on_ready" ||
    resolveRenderableBlockViewportEffects(config).length > 0
  );
}

export function PhiSlotChildFrameView({
  kind,
  slotSizePolicy,
  surfacePolicy,
  blockId,
  receiver,
  config,
  explicitInlineSize,
  explicitBlockSize,
  disableEffects = false,
  effectsState,
  className,
  style,
  builderWidgetTitle,
  builderWidgetSelected,
  builderWidgetPopupOpen,
  onClick,
  onClickCapture,
  onPointerLeave,
  anchorRef,
  children,
}: PhiSlotChildFrameViewProps) {
  const resolvedVisibility = config?.visibility ?? "visible";
  const resolvedEnabled = config?.enabled ?? true;
  const resolvedConfig = { ...config, visibility: resolvedVisibility };
  const geometry = resolvePhiRenderableBlockGeometry(resolvedConfig);
  const explicitAxes = resolvePhiSlotChildExplicitAxes(geometry);
  const resolvedExplicitInlineSize = explicitInlineSize ?? explicitAxes.explicitInlineSize;
  const resolvedExplicitBlockSize = explicitBlockSize ?? explicitAxes.explicitBlockSize;
  /*
   * The effective policy, not the declared one -- the frame is what states the policy to the CSS and to
   * whatever reads its attributes, and a frame carrying a width of its own while announcing "fill"
   * makes every reader below it wrong in the same way at once.
   */
  const policy = resolvePhiEffectiveSlotSizePolicy(resolvePhiSlotSizePolicy(slotSizePolicy, kind, config), {
    explicitInlineSize: resolvedExplicitInlineSize,
    explicitBlockSize: resolvedExplicitBlockSize,
  });
  const effectsStyle = disableEffects
    ? resolveRenderableBlockStaticEffectsStyle(resolvedConfig)
    : resolveRenderableBlockEffectsStyle(resolvedConfig);
  const effectsAttributes = disableEffects
    ? undefined
    : resolveRenderableBlockEffectsAttributes(resolvedConfig);
  /*
   * A declaration that names a value per profile is the stylesheet's, not the inline style's: the frame
   * writes the three answers as custom properties and `styles/layout.css` picks one by the room the
   * nearest `phi-slot` container offers (LAYOUTING.md, "Block geometry per profile").
   */
  const profile = resolvePhiSlotChildProfileStyle(geometry, policy);
  /*
   * A stated minimum width is the content's, not the frame's: the frame stays as wide as its slot and
   * scrolls. A Layout in the Builder keeps it on the frame, whose controls stand outside it.
   */
  const scrolls = phiSlotChildStatesMinWidth(geometry)
    && (kind === "widget" || resolvedConfig.renderMode !== "editor");
  const profileDeclarations = scrolls
    ? profile.declarations.filter((declaration) => declaration !== "min-width")
    : profile.declarations;
  const profileProperties = scrolls
    ? Object.fromEntries(Object.entries(profile.properties)
        .filter(([property]) => !property.startsWith("--phi-block-min-width")))
    : profile.properties;
  const surface = kind === "widget" && surfacePolicy === "frame"
    ? resolvePhiSurfaceStyle(resolvedConfig.surface, { cornerFallback: PHI_LAYOUT_SURFACE_RADIUS })
    : null;
  /*
   * A frame that paints a Surface is drawn even with nothing in it: the rule in `styles/layout.css` that
   * takes an empty live frame's Flex slot out of the row or column leaves a frame marked so in place.
   */
  const drawsSurface = surface != null && phiSurfaceDrawsChrome(resolvedConfig.surface);

  return (
    <div
      ref={anchorRef}
      hidden={resolvedVisibility === "hidden"}
      className={joinPhiClassNames(buildPhiSlotChildClassName(policy), className, resolvedConfig.className, surface?.className)}
      data-phi-slot-child-frame="true"
      data-phi-renderable-block="true"
      data-phi-slot-child-kind={kind}
      data-phi-block-id={blockId ?? undefined}
      data-phi-signal-receiver={receiver ?? undefined}
      data-phi-block-render-mode={resolvedConfig.renderMode}
      data-phi-block-visibility={resolvedVisibility}
      data-phi-viewport-flags={resolvedConfig.viewportFlags || undefined}
      data-phi-block-enabled={resolvedEnabled ? "true" : "false"}
      data-phi-slot-child-surface={drawsSurface ? "true" : undefined}
      data-phi-debug-scaffold={resolvedConfig.debugMode ? "on" : undefined}
      data-phi-builder-widget-title={builderWidgetTitle?.trim() || undefined}
      data-phi-builder-widget-selected={builderWidgetSelected ? "true" : undefined}
      data-phi-builder-popup-open={builderWidgetPopupOpen ? "true" : undefined}
      {...effectsAttributes}
      data-phi-effects-state={effectsState ?? effectsAttributes?.["data-phi-effects-state"]}
      {...(profileDeclarations.length === 0
        ? {}
        : { [PHI_BLOCK_PROFILED_ATTRIBUTE]: profileDeclarations.join(" ") })}
      data-phi-slot-scroll={scrolls ? "true" : undefined}
      {...buildPhiSlotChildDataAttributes(policy, {
        explicitInlineSize: resolvedExplicitInlineSize,
        explicitBlockSize: resolvedExplicitBlockSize,
        ...resolvePhiSlotChildSizeConstraints(geometry),
      })}
      style={{
        ...omitPhiBlockProfiledDeclarations(
          {
            ...resolvePhiSlotChildBaseStyle(policy),
            ...resolvePhiSlotChildSizeStyle(geometry, policy),
            ...(scrolls ? { minWidth: 0 } : {}),
          },
          profileDeclarations,
        ),
        ...profileProperties,
        ...(scrolls ? resolvePhiSlotChildContentMinimum(geometry) : {}),
        ...surface?.style,
        ...(resolvedConfig.zIndex == null ? {} : { zIndex: resolvedConfig.zIndex }),
        ...(resolvedConfig.opacity == null ? {} : { opacity: resolvedConfig.opacity }),
        ...(resolvedEnabled
          ? {}
          : {
              opacity: Math.min(resolvedConfig.opacity ?? 1, 0.5),
              pointerEvents: "none",
            }),
        ...(resolvedVisibility === "collapsed" ? { overflow: "hidden" } : {}),
        ...effectsStyle,
        ...style,
      }}
      onClick={onClick}
      onClickCapture={onClickCapture}
      onPointerLeave={onPointerLeave}
    >
      <PhiSurfaceGroundLayer ground={surface?.ground ?? null} />
      {surface?.className ? (
        <PhiSurfaceTone tone={resolvedConfig.surface?.tone}>{children}</PhiSurfaceTone>
      ) : children}
    </div>
  );
}
