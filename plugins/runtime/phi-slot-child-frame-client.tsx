"use client";

import { useCallback, useState, type ReactNode } from "react";

import type { PhiRenderableBlock } from "../../types";
import {
  resolveRenderableBlockEffectsAttributes,
  resolveRenderableBlockViewportEffects,
} from "../../helpers/renderable-block-effects";
import { usePhiSlotChildScrollFit } from "./use-phi-slot-child-scroll-fit";
import { PhiEffectsReadyTrigger } from "./phi-effects-ready-trigger";
import { PhiSlotChildEffectsVisibilityObserver } from "./phi-slot-child-effects-visibility-observer";
import { PhiSlotChildViewportEffectsObserver } from "./phi-slot-child-viewport-effects-observer";
import {
  createPhiRenderableBlockReceiver,
  usePhiRenderableBlockRuntime,
} from "../../components/runtime/renderable-block-runtime";
import {
  PhiRuntimeSignalEmissionBoundary,
  PhiSignalIdentityProvider,
} from "../../components/runtime/runtime-signal-identity";
import {
  PhiSlotChildFrameView,
  type PhiSlotChildFrameViewProps,
} from "./phi-slot-child-frame-view";
import type { PhiSlotChildFrameProps } from "./phi-slot-child-frame";
import { PhiLayoutSignalSurfaceProvider } from "../../components/layouts/phi-layout-signal-surface";
import { usePhiVisualAnchor } from "../../components/runtime/runtime-visual-anchors";

export function PhiSlotChildFrameClient({
  kind,
  blockId,
  config,
  runtime,
  signalScope,
  runtimeSignalEmissionsEnabled = true,
  chrome,
  children,
  ...viewProps
}: PhiSlotChildFrameProps) {
  const receiver = createPhiRenderableBlockReceiver(
    kind === "widget" ? "widget" : "layout",
    blockId,
  );
  const resolvedSignalScope = signalScope ?? (kind === "widget" ? "widget" : "layout");
  // The frame is where an instance is drawn, so it is what a Tour step pointing at `cms:<id>` finds.
  const visualAnchorRef = usePhiVisualAnchor<HTMLDivElement>(receiver);
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const anchorRef = useCallback((node: HTMLDivElement | null) => {
    visualAnchorRef(node);
    setFrame(node);
  }, [visualAnchorRef]);
  usePhiSlotChildScrollFit(frame);
  const blockRuntime = usePhiRenderableBlockRuntime({
    blockId,
    receiver,
    renderMode: config?.renderMode,
    visibility: config?.visibility,
    enabled: config?.enabled,
    debugMode: config?.debugMode,
    anchor: config?.anchor,
    zIndex: config?.zIndex,
    className: config?.className,
    size: config?.size,
    minSize: config?.minSize,
    maxSize: config?.maxSize,
    collapsedSizeHint: config?.collapsedSizeHint,
    surface: config?.surface,
    opacity: config?.opacity,
    effects: config?.effects,
    capabilities: config?.capabilities,
    runtime,
    signalScope: resolvedSignalScope,
  });
  const resolvedVisibility = blockRuntime.state.visibility ?? "visible";
  const resolvedEnabled = blockRuntime.state.enabled ?? true;
  const resolvedConfig: Partial<PhiRenderableBlock> = {
    ...config,
    visibility: resolvedVisibility,
    enabled: resolvedEnabled,
    renderMode: blockRuntime.state.renderMode,
    debugMode: blockRuntime.state.debugMode,
    className: blockRuntime.state.className,
    size: blockRuntime.state.size,
    minSize: blockRuntime.state.minSize,
    maxSize: blockRuntime.state.maxSize,
    collapsedSizeHint: blockRuntime.state.collapsedSizeHint,
    surface: blockRuntime.state.surface,
    zIndex: blockRuntime.state.zIndex,
    opacity: blockRuntime.state.opacity,
    effects: blockRuntime.state.effects,
    capabilities: blockRuntime.state.capabilities,
  };
  const effectsAttributes = viewProps.disableEffects
    ? undefined
    : resolveRenderableBlockEffectsAttributes(resolvedConfig);
  const viewportEffects = viewProps.disableEffects
    ? []
    : resolveRenderableBlockViewportEffects(resolvedConfig);
  const effectsTrigger = effectsAttributes?.["data-phi-effects-trigger"];
  const shouldObserveVisibility = effectsTrigger === "on_visible";
  const shouldWaitForReady = effectsTrigger === "on_ready";

  /*
   * A Layout draws its Surface itself, so what Signals set for it is handed to the Layout rather than
   * drawn here -- and only once a Signal has set something, so until then the Layout's own config (in the
   * Builder, the draft being edited) stays the answer.
   */
  const signalledLayoutSurface = kind !== "widget" && blockId != null
    && blockRuntime.state.surface !== (config?.surface ?? undefined)
    ? { blockId, surface: blockRuntime.state.surface ?? null }
    : null;

  const enhancedChildren = (
    <PhiSignalIdentityProvider
      value={{
        sender: receiver,
        receiver,
        scope: resolvedSignalScope,
      }}
    >
      <PhiRuntimeSignalEmissionBoundary enabled={runtimeSignalEmissionsEnabled}>
        <PhiLayoutSignalSurfaceProvider value={signalledLayoutSurface}>
          {children}
        </PhiLayoutSignalSurfaceProvider>
      </PhiRuntimeSignalEmissionBoundary>
      {chrome}
      {shouldObserveVisibility ? (
        <PhiSlotChildEffectsVisibilityObserver
          once={effectsAttributes?.["data-phi-effects-once"] !== "false"}
        />
      ) : null}
      {shouldWaitForReady ? <PhiEffectsReadyTrigger /> : null}
      {viewportEffects.length > 0 ? (
        <PhiSlotChildViewportEffectsObserver effects={viewportEffects} />
      ) : null}
    </PhiSignalIdentityProvider>
  );

  return (
    <PhiSlotChildFrameView
      {...viewProps as Omit<PhiSlotChildFrameViewProps, "children">}
      kind={kind}
      blockId={blockId}
      receiver={receiver}
      config={resolvedConfig}
      effectsState={blockRuntime.state.effectsState}
      anchorRef={anchorRef}
    >
      {enhancedChildren as ReactNode}
    </PhiSlotChildFrameView>
  );
}
