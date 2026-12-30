"use client";

import { cloneElement, isValidElement, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import { usePhiPageModeToken } from "../../../components/root/phi-config-provider";
import { usePhiPageModeTone } from "../../../components/surface/phi-surface-tone";

import { PhiEditScaffoldDrawer } from "./edit-scaffold-drawer";
import type { PhiCmsContentWidgetNode, PhiCmsLayoutRenderNode, PhiResolvedCmsRenderableTree } from "../../../types/cms";
import type { PhiCmsRenderIssue } from "../../../types/cms-plugins";
import { comparePhiCmsInstanceIds, type PhiCmsInstanceId } from "../../../types/cms-instance-id";
import type { PhiBlockRuntime } from "../../../types/widget-runtime";
import { PhiSlotChildFrame } from "../../../plugins/runtime/phi-slot-child-frame";
import {
  PhiLayoutDeleteButtonOverlay,
  PhiLayoutDragButtonOverlay,
  PhiLayoutPlusButtonOverlay,
} from "./clients/layout-scaffold-overlays";
import {
  PhiPlusButtonWidget,
} from "./clients/layout-scaffold-buttons";
import {
  usePhiStructureDroppable,
  type PhiStructureDragData,
  type PhiStructureDropTargetData,
} from "./structure-dnd";
import { PhiInlineTextEditor } from "../../../components/controls/phi-inline-text-editor";
import { PhiButtonControl } from "../../../components/controls/phi-button-control";
import {
  usePhiAuthoringLayoutDefinitionResolver,
  usePhiRuntimeModuleAuthoringRegistration,
  type PhiAuthoringLayoutDefinition,
} from "../../../plugins/runtime-modules/client-authoring-module";
import { usePhiRuntimeModuleState } from "../../../components/runtime/runtime-module-context";
import { PhiCmsRenderDiagnostic } from "../../../components/cms/phi-cms-render-diagnostic";
import { PhiCmsRenderErrorBoundary } from "../../../components/cms/phi-cms-render-error-boundary";
import type { PhiAnchorWidgetPlacement } from "../../../components/controls/phi-anchor-control-contract";
import type { PhiEffectsWidgetLabels } from "../../../components/widgets/label-types/effects";
import type { PhiAuthoringToolsLabels } from "../../../components/widgets/label-types/authoring-tools";
import { PhiAuthoringToolsLabelsProvider } from "../../../components/widgets/client/shared/phi-authoring-tools-labels";
import { PhiBuilderPageReferencesProvider } from "./page-references-provider";
import type {
  PhiCmsBuilderWidgetEditorInteraction,
  PhiCmsBuilderWidgetPlugin,
  PhiCmsWidgetAuthoringCanvas,
  PhiCmsWidgetAuthoringContext,
  PhiCmsLayoutPlugin,
  PhiRenderableBlockRenderMode,
  PhiRuntimeModuleClientWidgetDefinition,
} from "../../../types";
import type { PhiRenderableBlockBase, PhiRenderableBlockEffects, PhiSlotSizePolicy } from "../../../types";
import type { PhiSurfacePolicy } from "../../../types/surface";
import { intersectPhiInheritedViewportFlags } from "../../../types/access";
import type { PhiBuilderRootNodeDraft } from "./root-node-normalization";
import { mergeRenderableBlockDefaults } from "../../../helpers/renderable-block-serialization";
import { PHI_RENDERABLE_BLOCK_DEFAULT_TRANSITION } from "../../../helpers/renderable-block-defaults";
import { PhiWidgetEffectsToolButton } from "./clients/widget-effects-editor";
import {
  PHI_WIDGET_SCAFFOLD_POPUP_CLASS_NAME,
  PhiWidgetScaffoldPopupProvider,
} from "../../../components/widgets/client/shared/phi-widget-scaffold-popup";
import {
  buildPhiBuilderPreviewPageNode,
  buildPhiBuilderRootLayoutRenderNode,
  buildPhiBuilderRootNodeRenderConfig,
  normalizePhiBuilderRootNodeDraft,
  readPhiBuilderRootNodeDraft,
} from "./root-node-normalization";
import { resolvePhiRenderableBlockGeometry } from "../../../types/renderable-block-geometry";
import { resolvePhiRootScaffoldProperties } from "./builder-geometry";
import { PhiWidgetPreviewFallback } from "../../../components/widgets/built-in/widget-preview";
import { PhiWidgetEditorPlaceholder } from "../../../components/widgets/builder/widget-editor-placeholder";
import { splitPhiCmsLayoutNamespacedTypeKey } from "../../../constants/cms-layout-types";
import type {
  PhiLayoutEditInsertControl,
  PhiLayoutEditTitleControl,
} from "../../../components/layouts/phi-layout-contract";
import { PhiBuilderDemandControllerRegistration } from "./demand-controller-registration";
import type { PhiRuntimeControllerMaterializationOwner } from "../../../components/runtime/runtime-controller-materialization";
import { buildPhiBuilderRootNodeRenderableTree } from "./root-node-renderable-tree";
import {
  readPhiDeveloperBuilderEffectsPreview,
  usePhiDeveloperBuilderStateValue,
} from "./developer-workspace-store";
import { PhiIcon } from "../../../components/shell/phi-icon";

type PhiBuilderDemandControllerContext = {
  area: string;
  ownerKey: string;
  ownerMountScope: PhiRuntimeControllerMaterializationOwner;
  pageKey: string | null;
  regionType: number;
  tree: PhiResolvedCmsRenderableTree;
};

type PhiBuilderDemandControllerContextInput = Omit<PhiBuilderDemandControllerContext, "tree"> & {
  tree?: PhiResolvedCmsRenderableTree;
};

function resolvePhiAuthoringLayoutType(type: string) {
  const { pluginKey, typeKey } = splitPhiCmsLayoutNamespacedTypeKey(type);
  return `${pluginKey}/${typeKey}`;
}

function renderPhiLayoutInsertControl(
  control: PhiLayoutEditInsertControl,
  resolveDropTarget?: (
    target: { parentLayoutNodeId: PhiCmsInstanceId; slotIndex: number },
  ) => PhiStructureDropTargetData,
  parentLayoutNodeId?: PhiCmsInstanceId | null,
  renderInsertPicker?: (input: {
    trigger: ReactElement;
    slotIndex: number;
    targetNodeId: PhiCmsInstanceId;
  }) => ReactNode,
) {
  const commonProps = {
    slotIndex: control.slotIndex,
    label: control.label,
    ariaLabel: control.ariaLabel,
    onInsert: control.onInsert,
    dropTarget:
      resolveDropTarget && parentLayoutNodeId != null
        ? resolveDropTarget({
            parentLayoutNodeId,
            slotIndex: control.slotIndex,
          })
        : null,
  };
  const button = <PhiPlusButtonWidget {...commonProps} />;
  const trigger = renderInsertPicker && parentLayoutNodeId != null
    ? renderInsertPicker({
        trigger: <span style={{ display: "inline-flex" }}>{button}</span>,
        slotIndex: control.slotIndex,
        targetNodeId: parentLayoutNodeId,
      })
    : button;
  return control.presentation === "overlay" ? (
    <PhiLayoutPlusButtonOverlay
      key={control.key}
      {...commonProps}
      anchor={control.anchor}
      slotRole={control.slotRole}
      inset={control.inset}
    >
      {trigger}
    </PhiLayoutPlusButtonOverlay>
  ) : isValidElement(trigger) ? cloneElement(trigger, { key: control.key }) : trigger;
}

function renderPhiLayoutTitleControl(control: PhiLayoutEditTitleControl) {
  return (
    <PhiInlineTextEditor
      autoFocus
      variant="underlined"
      value={control.value}
      onChange={control.onChange}
      onCommit={control.onCommit}
      onCancel={control.onCancel}
      collapsibleTitleControl
      ariaLabel={control.ariaLabel}
      style={control.style}
    />
  );
}

function PhiAuthoringWidgetLoader({
  widget,
  config,
  slotSizePolicy,
  demandControllerContext,
  renderUnavailable,
  children,
}: {
  widget: PhiCmsContentWidgetNode;
  config: Partial<PhiRenderableBlockBase>;
  slotSizePolicy?: PhiSlotSizePolicy;
  demandControllerContext?: PhiBuilderDemandControllerContext;
  /**
   * Frames the diagnostic of a Widget that cannot be drawn.
   *
   * `children` builds the scaffold, and it is only called once type, owner Module and plugin are all
   * there -- so a Widget that failed any of them stood on the canvas as a bare notice: a click on it
   * went to the Layout underneath and nothing could remove it. The caller frames the notice instead.
   */
  renderUnavailable?: (diagnostic: ReactNode) => ReactNode;
  children: (
    plugin: PhiCmsBuilderWidgetPlugin<unknown>,
    definition: PhiRuntimeModuleClientWidgetDefinition,
  ) => ReactNode;
}) {
  const type = widget.widgetType;
  const blockId = widget.id;
  const activeModules = usePhiRuntimeModuleState();
  const definition = activeModules.widgetDefinitionsByType.get(type);
  const authoringModule = usePhiRuntimeModuleAuthoringRegistration(definition?.ownerModuleId);
  const frameUnavailable = (diagnostic: ReactNode) => renderUnavailable ? renderUnavailable(diagnostic) : diagnostic;
  const unavailable = (issue: Pick<PhiCmsRenderIssue, "code" | "detail"> & Pick<Partial<PhiCmsRenderIssue>, "moduleId">) =>
    frameUnavailable(<PhiCmsRenderDiagnostic issue={{ kind: "widget", type, blockId, ...issue }} />);
  if (!definition) {
    const moduleIsInactive = !activeModules.widgetTypes.has(type);
    return unavailable({
      code: moduleIsInactive ? "missing-module" : "missing-renderer",
      detail: moduleIsInactive
        ? "No active Canvas module provides this widget type."
        : "Active widget metadata is unavailable in the Canvas runtime context.",
    });
  }
  if (
    !activeModules.moduleIds.has(definition.ownerModuleId) ||
    !activeModules.widgetTypes.has(type)
  ) {
    return unavailable({
      code: "missing-module",
      moduleId: definition.ownerModuleId,
      detail: "Widget owner module is not active in the current Canvas sandbox.",
    });
  }

  if (!authoringModule) {
    return unavailable({
      code: "missing-renderer",
      moduleId: definition.ownerModuleId,
      detail: "Widget owner module does not provide its declared AuthoringClient.",
    });
  }

  const WidgetModule = authoringModule.WidgetModule;

  return (
    <PhiCmsRenderErrorBoundary
      kind="widget"
      blockId={blockId}
      typeKey={type}
      moduleId={definition.ownerModuleId}
      renderDiagnostic={renderUnavailable}
    >
      <Suspense fallback={(
        <PhiSlotChildFrame
          kind="widget"
          slotSizePolicy={slotSizePolicy ?? definition.slotSizePolicy}
          surfacePolicy={definition.surface}
          blockId={null}
          config={config}
          disableEffects
          runtimeSignalEmissionsEnabled={false}
          className="phi-widget-authoring-loading"
        >
          <PhiWidgetPreviewFallback
            widget={widget}
            pluginTitle={definition.title}
          />
        </PhiSlotChildFrame>
      )}>
        <WidgetModule type={type}>
          {(plugin) => plugin
            ? demandControllerContext && plugin.requiredRuntimeControllers
              ? (
                  <PhiBuilderDemandControllerRegistration
                    area={demandControllerContext.area}
                    ownerKey={demandControllerContext.ownerKey}
                    ownerMountScope={demandControllerContext.ownerMountScope}
                    pageKey={demandControllerContext.pageKey}
                    widget={widget}
                    tree={demandControllerContext.tree}
                    plugin={plugin}
                  >
                    {children(plugin, definition)}
                  </PhiBuilderDemandControllerRegistration>
                )
              : children(plugin, definition)
            : unavailable({
                code: "missing-renderer",
                moduleId: definition.ownerModuleId,
                detail: "Widget is not registered in its owner module's authoring catalog.",
              })}
        </WidgetModule>
      </Suspense>
    </PhiCmsRenderErrorBoundary>
  );
}

function PhiAuthoringLayoutLoader({
  type,
  kind,
  blockId,
  renderUnavailable,
  children,
}: {
  type: string;
  kind: "layout";
  blockId: PhiCmsInstanceId | null;
  /** Frames the diagnostic of a Layout that cannot be drawn; see `PhiAuthoringWidgetLoader`. */
  renderUnavailable?: (diagnostic: ReactNode) => ReactNode;
  children: (
    plugin: PhiCmsLayoutPlugin<unknown>,
    definition: PhiAuthoringLayoutDefinition,
    widgetDefinitionsByType: ReadonlyMap<string, PhiRuntimeModuleClientWidgetDefinition>,
    resolveLayoutDefinition: (type: string) => PhiAuthoringLayoutDefinition | null,
  ) => ReactNode;
}) {
  const activeModules = usePhiRuntimeModuleState();
  const layoutType = resolvePhiAuthoringLayoutType(type);
  const resolveLayoutDefinition = usePhiAuthoringLayoutDefinitionResolver();
  const definition = resolveLayoutDefinition(layoutType);
  const unavailable = (issue: Pick<PhiCmsRenderIssue, "code" | "detail"> & Pick<Partial<PhiCmsRenderIssue>, "moduleId">) => {
    const diagnostic = <PhiCmsRenderDiagnostic issue={{ kind, type, blockId, ...issue }} />;
    return renderUnavailable ? renderUnavailable(diagnostic) : diagnostic;
  };
  if (!definition) {
    return unavailable({
      code: "missing-renderer",
      detail: "Layout does not provide a client authoring loader.",
    });
  }
  if (
    !activeModules.moduleIds.has(definition.ownerModuleId) ||
    !activeModules.layoutTypes.has(layoutType)
  ) {
    return unavailable({
      code: "missing-module",
      moduleId: definition.ownerModuleId,
      detail: "Layout owner module is not active in the current Canvas sandbox.",
    });
  }

  const LazyAuthoringLayout = definition.component;
  return (
    <PhiCmsRenderErrorBoundary
      kind={kind}
      blockId={blockId}
      typeKey={type}
      moduleId={definition.ownerModuleId}
      renderDiagnostic={renderUnavailable}
    >
      <Suspense fallback={null}>
        <LazyAuthoringLayout>
          {(plugin) => children(plugin, definition, activeModules.widgetDefinitionsByType, resolveLayoutDefinition)}
        </LazyAuthoringLayout>
      </Suspense>
    </PhiCmsRenderErrorBoundary>
  );
}

function resolveRootNodeEditSlotAnchor(rootNode: { editSlotAnchor?: PhiAnchorWidgetPlacement | null }) {
  return rootNode.editSlotAnchor ?? undefined;
}

function resolveRootNodeSlotChildKind(
  kind: PhiBuilderRootNodeDraft["kind"] | null | undefined,
): "widget" | "layout" {
  if (kind === "widget" || kind === "layout") {
    return kind;
  }

  return "layout";
}

function buildSlotTitlesPatch(
  config: Record<string, unknown> | null | undefined,
  slotIndex: number,
  title: string,
) {
  const currentTitles = Array.isArray(config?.slotTitles)
    ? config.slotTitles.map((candidate) => (typeof candidate === "string" ? candidate : ""))
    : [];
  const nextTitles = currentTitles.slice();

  while (nextTitles.length <= slotIndex) {
    nextTitles.push("");
  }
  nextTitles[slotIndex] = title.trim();
  while (nextTitles.length > 0 && !nextTitles[nextTitles.length - 1]) {
    nextTitles.pop();
  }

  return { slotTitles: nextTitles };
}

function hasRenderableBlockPreviewEffects(config: PhiRenderableBlockBase | null | undefined) {
  return (Array.isArray(config?.effects?.transitions) && config.effects.transitions.length > 0) ||
    (Array.isArray(config?.effects?.viewportEffects) && config.effects.viewportEffects.length > 0);
}

function formatEffectsPreviewLabel(config: PhiRenderableBlockBase | null | undefined, blockKind: "widget" | "layout") {
  const transitions = config?.effects?.transitions ?? [];
  if (transitions.length === 0) {
    return `Preview ${blockKind} viewport effects`;
  }

  const transitionLabel = transitions
    .map((transition) => {
      const type = transition.type ?? "fade";
      const mode = transition.mode ?? "in";
      if (type === "slide") {
        return `${type} ${mode} ${transition.direction ?? "bottom"}`;
      }
      if (type === "flip" || type === "rotate") {
        return `${type} ${mode} ${transition.axis ?? (type === "flip" ? "y" : "z")}`;
      }
      return `${type} ${mode}`;
    })
    .join(", ");
  return (config?.effects?.viewportEffects?.length ?? 0) > 0
    ? `${transitionLabel}; viewport effects`
    : transitionLabel;
}

function resolveEffectsPreviewDurationMs(config: PhiRenderableBlockBase | null | undefined) {
  const transitions = config?.effects?.transitions ?? [];
  const transitionDurationMs = transitions.reduce((maxDuration, transition) => {
    const durationMs = typeof transition.durationMs === "number" && Number.isFinite(transition.durationMs)
      ? transition.durationMs
      : PHI_RENDERABLE_BLOCK_DEFAULT_TRANSITION.durationMs ?? 1000;
    const delayMs = typeof transition.delayMs === "number" && Number.isFinite(transition.delayMs)
      ? transition.delayMs
      : PHI_RENDERABLE_BLOCK_DEFAULT_TRANSITION.delayMs ?? 0;

    return Math.max(maxDuration, durationMs + delayMs);
  }, 0);
  return (config?.effects?.viewportEffects?.length ?? 0) > 0
    ? Math.max(transitionDurationMs, PHI_RENDERABLE_BLOCK_DEFAULT_TRANSITION.durationMs ?? 1000)
    : transitionDurationMs;
}

function PhiEffectsPreviewButton({
  config,
  blockKind,
  onRun,
}: {
  config: PhiRenderableBlockBase | null | undefined;
  blockKind: "widget" | "layout";
  onRun: () => void;
}) {
  const previewLabel = formatEffectsPreviewLabel(config, blockKind);
  // In the editor's mode, not a tone's: the button is the Builder's, whatever mode the Widget is drawn in.
  const pageModeTone = usePhiPageModeTone();

  return (
    /*
     * The preview sits on the widget it previews, which selects on a press; the press stops at the
     * element around the button and never takes focus from what is being edited. `display: contents`
     * leaves the button positioned against the scaffold exactly as before.
     */
    <span
      style={{ display: "contents" }}
      onMouseDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={(event) => event.stopPropagation()}
    >
      {pageModeTone.wrap(<PhiButtonControl
        className="phi-layout-affordance phi-layout-affordance--effects-preview"
        ariaLabel={previewLabel}
        tooltip={previewLabel}
        icon={<PhiIcon name="node-index" size="inherit" />}
        type="text"
        size="small"
        onClick={onRun}
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          zIndex: 4,
          transform: "translate(-50%, -50%)",
          // Its own size, for the same reason the tool bar states its width inline: it stands in a frame
          // whose children `styles/layout.css` stretches, and a stylesheet answer did not hold there.
          width: "var(--phi-control-height)",
          "--phi-layout-affordance-size": "var(--phi-control-height)",
        } as CSSProperties & Record<`--${string}`, string>}
      />)}
    </span>
  );
}

function PhiSignalWiringToolButton({ onOpen }: { onOpen: () => void }) {
  return (
    // A tool in the widget's own toolbar: the press stops around the button and keeps focus where it was.
    <span
      style={{ display: "contents" }}
      onPointerDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={(event) => event.stopPropagation()}
    >
      <PhiButtonControl
        type="text"
        size="small"
        ariaLabel="Wire signals"
        tooltip="Wire signals"
        /*
         * Not a chain link: that glyph is the Rich Text Widget's own tool for an embedded link, and the
         * two sat side by side in the same toolbar meaning entirely different things. The flow-graph
         * glyph is taken by the effects editor, so wiring gets the connected-nodes one.
         */
        icon={<PhiIcon name="share-alt" size="inherit" />}
        onClick={onOpen}
      />
    </span>
  );
}

function PhiViewportIntersectionDiagnostic() {
  return (
    <span
      aria-label="This block is hidden at every viewport because its visibility does not overlap its ancestors."
      title="Hidden at every viewport: this block's Compact/Medium/Wide selection has no overlap with its ancestors."
      style={{
        alignItems: "center",
        color: "var(--phi-color-warning)",
        display: "inline-flex",
        height: "var(--phi-control-height-sm)",
        justifyContent: "center",
        width: "var(--phi-control-height-sm)",
      }}
    >
      <PhiIcon name="warning" size="inherit" />
    </span>
  );
}

const PHI_WIDGET_AUTHORING_TEXT_SELECTOR = [
  "textarea:not([disabled]):not([readonly])",
  "input:not([disabled]):not([readonly]):not([type='button']):not([type='checkbox']):not([type='radio']):not([type='submit']):not([type='reset'])",
  "[contenteditable='true']",
].join(", ");

function findPhiWidgetAuthoringTextTarget(
  container: HTMLElement | null,
  clientX: number,
  clientY: number,
) {
  if (!container) {
    return null;
  }

  return [...container.querySelectorAll<HTMLElement>(PHI_WIDGET_AUTHORING_TEXT_SELECTOR)]
    .find((candidate) => {
      const rect = candidate.getBoundingClientRect();
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      );
    }) ?? null;
}

function PhiWidgetEffectsPreviewFrame({
  kind,
  slotSizePolicy,
  surfacePolicy,
  blockId,
  regionKey,
  config: committedConfig,
  title,
  scaffoldLabel,
  editorInteraction = "inert",
  onSelect,
  dropTarget,
  tools,
  style,
  children,
}: {
  kind: "widget";
  slotSizePolicy?: Parameters<typeof PhiSlotChildFrame>[0]["slotSizePolicy"];
  surfacePolicy?: PhiSurfacePolicy;
  blockId?: PhiCmsInstanceId | null;
  regionKey: string | null;
  config: Partial<PhiRenderableBlockBase>;
  title?: string | null;
  /** The band's text, where it says more than the name alone; the name is what `aria-label` speaks. */
  scaffoldLabel?: string | null;
  editorInteraction?: PhiCmsBuilderWidgetEditorInteraction;
  onSelect?: () => void;
  dropTarget?: PhiStructureDropTargetData | null;
  tools?: ReactNode;
  style?: CSSProperties;
  children: ReactNode;
}) {
  // The editor's colours, not a tone's: a Widget inside a toned Surface is marked in the page's mode.
  const token = usePhiPageModeToken();
  const selected = usePhiDeveloperBuilderStateValue((state) =>
      blockId != null &&
      regionKey != null &&
      state.selectedRootRegionKey === regionKey &&
      state.nodeKind === "widget" &&
      state.nodeId === blockId,
  );
  /*
   * What the node is drawn with: the draft, or -- while its Effects editor stands open on this node --
   * what that editor shows at this moment.
   *
   * A transparency is chosen by looking at it, so the number has to be on the page while the handle is
   * still under the finger; the draft learns it when Save is pressed. Overlaying the whole `effects`
   * rather than one property keeps this the editor's picture and not a second opinion about it.
   */
  const effectsPreview = usePhiDeveloperBuilderStateValue((state) => readPhiDeveloperBuilderEffectsPreview(state, "widget", blockId ?? null),
  );
  const config = effectsPreview
    ? { ...committedConfig, effects: effectsPreview }
    : committedConfig;
  const [previewRunId, setPreviewRunId] = useState(0);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isAuthoringActive, setIsAuthoringActive] = useState(false);
  const [isToolbarPopupOpen, setIsToolbarPopupOpen] = useState(false);
  const authoringContentRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<HTMLDivElement>(null);
  const authoringFocusTargetRef = useRef<HTMLElement | null>(null);
  const suppressInspectorRef = useRef(false);
  const suppressInspectorFrameRef = useRef<number | null>(null);
  const outsideClickCleanupRef = useRef<(() => void) | null>(null);
  const previewDurationMs = resolveEffectsPreviewDurationMs(config);
  const supportsAuthoring = editorInteraction === "authoring";
  const {
    accepted: dropAccepted,
    isOver: dropIsOver,
    setNodeRef: setDropNodeRef,
  } = usePhiStructureDroppable(dropTarget ?? null);

  const armOutsideClickConsumption = useCallback(() => {
    outsideClickCleanupRef.current?.();
    const consumeOutsideClick = (clickEvent: MouseEvent) => {
      clickEvent.preventDefault();
      clickEvent.stopImmediatePropagation();
      outsideClickCleanupRef.current?.();
    };
    const cleanupTimer = window.setTimeout(() => {
      outsideClickCleanupRef.current?.();
    }, 750);
    outsideClickCleanupRef.current = () => {
      document.removeEventListener("click", consumeOutsideClick, true);
      window.clearTimeout(cleanupTimer);
      outsideClickCleanupRef.current = null;
    };
    document.addEventListener("click", consumeOutsideClick, true);
  }, []);

  useEffect(() => {
    if (!isAuthoringActive) {
      return undefined;
    }

    const frameId = window.requestAnimationFrame(() => {
      const content = authoringContentRef.current;
      const focusTarget = authoringFocusTargetRef.current;
      authoringFocusTargetRef.current = null;
      const resolvedFocusTarget = focusTarget ?? content;
      resolvedFocusTarget?.focus();
      if (focusTarget?.isContentEditable) {
        focusTarget.click();
      }
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [isAuthoringActive]);

  useEffect(() => () => {
    if (suppressInspectorFrameRef.current != null) {
      window.cancelAnimationFrame(suppressInspectorFrameRef.current);
    }
    outsideClickCleanupRef.current?.();
  }, []);

  useEffect(() => {
    if (!isAuthoringActive) {
      return undefined;
    }

    const scaffold = authoringContentRef.current?.closest(".phi-builder-widget-scaffold");
    if (!scaffold) {
      return undefined;
    }

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && scaffold.contains(target)) {
        return;
      }
      if (target instanceof Element && target.closest(`.${PHI_WIDGET_SCAFFOLD_POPUP_CLASS_NAME}`)) {
        return;
      }

      armOutsideClickConsumption();
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown, true);
    return () => document.removeEventListener("pointerdown", handleOutsidePointerDown, true);
  }, [armOutsideClickConsumption, isAuthoringActive]);

  useEffect(() => {
    if (!isToolbarPopupOpen) {
      return undefined;
    }

    const scaffold = authoringContentRef.current?.closest(".phi-builder-widget-scaffold");
    if (!scaffold) {
      return undefined;
    }

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      if (scaffold.contains(target) || target.closest(`.${PHI_WIDGET_SCAFFOLD_POPUP_CLASS_NAME}`)) {
        return;
      }

      armOutsideClickConsumption();
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown, true);
    return () => document.removeEventListener("pointerdown", handleOutsidePointerDown, true);
  }, [armOutsideClickConsumption, isToolbarPopupOpen]);

  const suppressInspectorForCurrentPointerAction = () => {
    suppressInspectorRef.current = true;
    if (suppressInspectorFrameRef.current != null) {
      window.cancelAnimationFrame(suppressInspectorFrameRef.current);
    }
    suppressInspectorFrameRef.current = window.requestAnimationFrame(() => {
      suppressInspectorRef.current = false;
      suppressInspectorFrameRef.current = null;
    });
  };

  const finishAuthoringOnPointerLeave = () => {
    const scaffold = authoringContentRef.current?.closest(".phi-builder-widget-scaffold");
    const activeElement = document.activeElement;

    suppressInspectorForCurrentPointerAction();
    if (scaffold && activeElement instanceof HTMLElement && scaffold.contains(activeElement)) {
      activeElement.blur();
    }
    setIsAuthoringActive(false);
  };

  const renderEditorLayers = () => (
    <>
      <div
        ref={authoringContentRef}
        className={[
          "phi-builder-widget-scaffold__content",
          isAuthoringActive ? "phi-builder-widget-scaffold__content--authoring" : null,
        ].filter(Boolean).join(" ")}
        data-phi-builder-scaffold-action={isAuthoringActive ? "true" : undefined}
        data-phi-builder-authoring-active={isAuthoringActive ? "true" : undefined}
        inert={isAuthoringActive ? undefined : true}
        tabIndex={isAuthoringActive ? -1 : undefined}
        onBlurCapture={isAuthoringActive ? (event) => {
          const nextTarget = event.relatedTarget;
          if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) {
            return;
          }
          suppressInspectorForCurrentPointerAction();
          setIsAuthoringActive(false);
        } : undefined}
        onClick={isAuthoringActive ? (event) => event.stopPropagation() : undefined}
        onDoubleClick={isAuthoringActive ? (event) => event.stopPropagation() : undefined}
        onMouseDown={isAuthoringActive ? (event) => event.stopPropagation() : undefined}
        onPointerDown={isAuthoringActive ? (event) => event.stopPropagation() : undefined}
        onKeyDown={isAuthoringActive ? (event) => {
          event.stopPropagation();
          if (event.key === "Escape" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            setIsAuthoringActive(false);
            interactionRef.current?.focus();
          }
        } : undefined}
      >
        {children}
      </div>
      <div
        ref={(node) => {
          interactionRef.current = node;
          setDropNodeRef(node);
        }}
        className="phi-builder-widget-scaffold__interaction"
        role={onSelect ? "button" : undefined}
        tabIndex={onSelect ? 0 : undefined}
        aria-label={onSelect ? `Select ${title?.trim() || "widget"}` : undefined}
        aria-hidden={onSelect ? undefined : true}
        data-phi-structure-drop-state={
          dropAccepted ? "accepted" : dropIsOver ? "rejected" : undefined
        }
        onClick={onSelect ? (event) => {
          event.stopPropagation();

          if (suppressInspectorRef.current) {
            suppressInspectorRef.current = false;
            return;
          }

          if (supportsAuthoring) {
            const authoringTarget = findPhiWidgetAuthoringTextTarget(
              authoringContentRef.current,
              event.clientX,
              event.clientY,
            );
            if (authoringTarget) {
              authoringFocusTargetRef.current = authoringTarget;
              setIsAuthoringActive(true);
              return;
            }
          }

          onSelect();
        } : undefined}
        onKeyDown={onSelect ? (event: KeyboardEvent<HTMLDivElement>) => {
          if (event.key !== "Enter" && event.key !== " ") {
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          onSelect();
        } : undefined}
      />
      <div className="phi-builder-widget-scaffold__state" aria-hidden="true" />
    </>
  );

  useEffect(() => {
    if (!isPreviewing) {
      return undefined;
    }

    const timeout = window.setTimeout(() => setIsPreviewing(false), previewDurationMs + 50);
    return () => window.clearTimeout(timeout);
  }, [isPreviewing, previewDurationMs, previewRunId]);

  const widgetScaffoldStyle = {
    ...style,
    "--phi-builder-widget-scaffold-hover-border": token.colorWarningBorder,
    "--phi-builder-widget-scaffold-hover-background": `color-mix(in srgb, ${token.colorWarningBg} 50%, transparent)`,
    "--phi-builder-widget-scaffold-selected-border": token.colorWarning,
    "--phi-builder-widget-scaffold-selected-background": `color-mix(in srgb, ${token.colorWarningBg} 70%, transparent)`,
    "--phi-builder-widget-scaffold-debug-border": token.colorInfoBorder,
    "--phi-builder-widget-scaffold-drop-accepted": token.colorSuccess,
    "--phi-builder-widget-scaffold-drop-rejected": token.colorError,
    "--phi-builder-widget-scaffold-label-background": token.colorWarningBg,
    "--phi-builder-widget-scaffold-label-border": token.colorWarningBorder,
    "--phi-builder-widget-scaffold-label-color": token.colorWarningText,
  } satisfies CSSProperties & Record<`--${string}`, string>;

  /*
   * While the Widget is being written in, the scaffold steps back.
   *
   * The band, the toolbar, the drag handle, the delete and inspector buttons and the effects preview are
   * all chrome for a Widget one is looking at, and they sit on top of the surface one is typing into --
   * the preview button stood dead centre of the text editor, the toolbar over its first line. None of it
   * has anything to add while a text is being written, and what it does instead is cover the text and
   * offer a drag handle for a node the pointer is inside of.
   *
   * The tools are not rendered; the band and the outline are the stylesheet's, drawn from hovering and
   * from the attributes below, so they are switched off there -- and the band deliberately by `content`
   * rather than by withholding its text, because an absent attribute still leaves `attr()` an empty
   * string to draw a bordered chip from.
   */
  const scaffoldChrome = isAuthoringActive ? null : tools;

  if (!hasRenderableBlockPreviewEffects(config)) {
    return (
      <PhiWidgetScaffoldPopupProvider onOpenChange={setIsToolbarPopupOpen}>
        <PhiSlotChildFrame
          kind={kind}
          slotSizePolicy={slotSizePolicy}
          surfacePolicy={surfacePolicy}
          blockId={blockId}
          config={config}
          disableEffects
          runtimeSignalEmissionsEnabled={false}
          className="phi-builder-widget-scaffold"
          style={widgetScaffoldStyle}
          builderWidgetTitle={scaffoldLabel?.trim() || title}
          builderWidgetSelected={selected}
          builderWidgetPopupOpen={isToolbarPopupOpen}
          onPointerLeave={isAuthoringActive && !isToolbarPopupOpen ? finishAuthoringOnPointerLeave : undefined}
          chrome={scaffoldChrome}
        >
          {renderEditorLayers()}
        </PhiSlotChildFrame>
      </PhiWidgetScaffoldPopupProvider>
    );
  }

  const previewConfig: Partial<PhiRenderableBlockBase> = {
    ...config,
    effects: {
      ...config.effects,
      transitionTrigger: "on_mount",
    },
  };
  return (
    <PhiWidgetScaffoldPopupProvider onOpenChange={setIsToolbarPopupOpen}>
      <PhiSlotChildFrame
        key={`effects-preview-${previewRunId}`}
        kind={kind}
        slotSizePolicy={slotSizePolicy}
        surfacePolicy={surfacePolicy}
        blockId={blockId}
        config={previewConfig}
        disableEffects={!isPreviewing}
        runtimeSignalEmissionsEnabled={false}
        className="phi-builder-widget-scaffold"
        style={widgetScaffoldStyle}
        builderWidgetTitle={scaffoldLabel?.trim() || title}
        builderWidgetSelected={selected}
        builderWidgetPopupOpen={isToolbarPopupOpen}
        onPointerLeave={isAuthoringActive && !isToolbarPopupOpen ? finishAuthoringOnPointerLeave : undefined}
        chrome={scaffoldChrome === null ? null : (
          <>
            {scaffoldChrome}
            {!isPreviewing ? (
              <PhiEffectsPreviewButton
                config={config}
                blockKind="widget"
                onRun={() => {
                  setIsPreviewing(false);
                  window.requestAnimationFrame(() => {
                    setPreviewRunId((current) => current + 1);
                    setIsPreviewing(true);
                  });
                }}
              />
            ) : null}
          </>
        )}
      >
        {renderEditorLayers()}
      </PhiSlotChildFrame>
    </PhiWidgetScaffoldPopupProvider>
  );
}

function PhiLayoutEffectsPreviewFrame({
  kind,
  slotSizePolicy,
  blockId,
  config: committedConfig,
  explicitInlineSize,
  explicitBlockSize,
  children,
}: {
  kind: "layout";
  slotSizePolicy?: PhiSlotSizePolicy;
  blockId?: PhiCmsInstanceId | null;
  config: Partial<PhiRenderableBlockBase>;
  explicitInlineSize?: boolean;
  explicitBlockSize?: boolean;
  children: ReactNode;
}) {
  // The same live picture the Widget frame draws, for the Layout whose own toolbar opened the editor.
  const effectsPreview = usePhiDeveloperBuilderStateValue((state) => readPhiDeveloperBuilderEffectsPreview(state, "layout", blockId ?? null),
  );
  const config = effectsPreview
    ? { ...committedConfig, effects: effectsPreview }
    : committedConfig;
  const [previewRunId, setPreviewRunId] = useState(0);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const previewDurationMs = resolveEffectsPreviewDurationMs(config);

  useEffect(() => {
    if (!isPreviewing) {
      return undefined;
    }

    const timeout = window.setTimeout(() => setIsPreviewing(false), previewDurationMs + 50);
    return () => window.clearTimeout(timeout);
  }, [isPreviewing, previewDurationMs, previewRunId]);

  const hasPreviewEffects = hasRenderableBlockPreviewEffects(config);
  const previewConfig: Partial<PhiRenderableBlockBase> = hasPreviewEffects
    ? {
        ...config,
        effects: {
          ...config.effects,
          transitionTrigger: "on_mount",
        },
      }
    : config;

  return (
    <PhiSlotChildFrame
      key={hasPreviewEffects ? `layout-effects-preview-${blockId ?? "root"}-${previewRunId}` : undefined}
      className="phi-builder-root-scaffold__slot"
      kind={kind}
      slotSizePolicy={slotSizePolicy}
      blockId={blockId}
      config={previewConfig}
      explicitInlineSize={explicitInlineSize}
      explicitBlockSize={explicitBlockSize}
      disableEffects={!hasPreviewEffects || !isPreviewing}
    >
      {children}
      {hasPreviewEffects && !isPreviewing ? (
        <PhiEffectsPreviewButton
          config={config}
          blockKind={kind}
          onRun={() => {
            setIsPreviewing(false);
            window.requestAnimationFrame(() => {
              setPreviewRunId((current) => current + 1);
              setIsPreviewing(true);
            });
          }}
        />
      ) : null}
    </PhiSlotChildFrame>
  );
}

/**
 * The band under a scaffold: what this node is called, and then what it is.
 *
 * Both belong there. The type is how somebody recognizes a Block they did not place, and the name a
 * Preset gave it -- "dev home hero" -- is what tells two Markdown Widgets on one Page apart. On a
 * Widget the name used to take the type's place, so on every Page built from a Preset the canvas
 * stopped saying what anything was; a Layout said only its type and never its name.
 *
 * A node inserted through the picker is handed the type's own title as its name
 * (`buildInsertedWidgetNode`), and "Markdown: Markdown" says nothing twice. So a name that is the type
 * is not a name here. `typeName` is what that comparison is against, which for a Layout is the type
 * without the trailing kind -- the picker writes "Vertical Flex", the band reads "Vertical Flex layout".
 */
function formatPhiScaffoldLabel(
  name: string | null | undefined,
  typeLabel: string,
  typeName: string = typeLabel,
) {
  const resolvedName = name?.trim();

  return !resolvedName || resolvedName === typeName.trim()
    ? typeLabel
    : `${resolvedName}: ${typeLabel}`;
}

function formatLayoutScaffoldLabel(
  typeKey: string,
  _kind: "layout" | "widget" | null | undefined,
  definitionTitle?: string | null,
  name?: string | null,
) {
  const typeTitle = splitPhiCmsLayoutNamespacedTypeKey(typeKey)
    .typeKey
    ?.split("-")
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ") ?? "Layout";
  const kindLabel = "layout";
  const typeName = definitionTitle?.trim() || typeTitle;

  return formatPhiScaffoldLabel(name, `${typeName} ${kindLabel}`, typeName);
}

/** A Layout node as the scaffold takes it: the node, and the anchor its slots are edited at. */
export function resolveLayoutNodeRootProps(node: PhiCmsLayoutRenderNode) {
  return {
    ...readPhiBuilderRootNodeDraft(node),
    editSlotAnchor: normalizePhiBuilderRootNodeDraft(readPhiBuilderRootNodeDraft(node)).rootNodeAnchor ?? undefined,
  };
}

function resolvePhiAuthoringLayoutRenderer(
  plugin: PhiCmsLayoutPlugin<unknown>,
  definition: PhiAuthoringLayoutDefinition,
  renderMode: PhiRenderableBlockRenderMode,
) {
  if (renderMode === "live") {
    return definition.renderPolicies.runtime === "custom" ? plugin.render : null;
  }

  if (renderMode === "preview") {
    return definition.renderPolicies.preview === "runtimeReadOnly" ? plugin.render : null;
  }

  if (definition.renderPolicies.authoring === "custom") {
    return plugin.renderEditor;
  }

  return definition.renderPolicies.authoring === "usePreview" &&
    definition.renderPolicies.preview === "runtimeReadOnly"
    ? plugin.render
    : null;
}

/**
 * The house placeholder on the canvas, for a Widget that leaves `renderEditor` out: its name, its type
 * and its description, still. Leaving it out is the declaration; nothing else falls back to it.
 */
function renderPhiAuthoringWidgetPlaceholder(
  plugin: PhiCmsBuilderWidgetPlugin<unknown>,
): NonNullable<PhiCmsBuilderWidgetPlugin<unknown>["renderEditor"]> {
  return function PhiAuthoringWidgetPlaceholder({ widget }) {
    return <PhiWidgetEditorPlaceholder widget={widget} pluginTitle={plugin.title} summary={plugin.description} />;
  };
}

function resolvePhiAuthoringWidgetRenderer(
  plugin: PhiCmsBuilderWidgetPlugin<unknown>,
  definition: PhiRuntimeModuleClientWidgetDefinition,
) {
  switch (definition.renderPolicies.authoring) {
    case "custom":
      return plugin.renderEditor ?? renderPhiAuthoringWidgetPlaceholder(plugin);
    case "usePreview":
      // `loadAuthoring` supplies the explicit client-safe preview adapter. It is never the server
      // plugin's `renderPreview()` implementation or an implicit runtime fallback.
      return plugin.renderEditor ?? renderPhiAuthoringWidgetPlaceholder(plugin);
  }
}

function resolvePhiAuthoringLayoutConfigParser(
  plugin: PhiCmsLayoutPlugin<unknown>,
) {
  return plugin.parseConfig;
}

function resolvePhiRootNodeRenderedBody(
  rootNode: PhiBuilderRootNodeDraft,
  renderMode: PhiRenderableBlockRenderMode,
  plugin: PhiCmsLayoutPlugin<unknown>,
  definition: PhiAuthoringLayoutDefinition,
  widgetDefinitionsByType: ReadonlyMap<string, PhiRuntimeModuleClientWidgetDefinition>,
  regionKey: string | null,
  renderChildLayoutNode?: (node: PhiCmsLayoutRenderNode) => ReactNode,
  onDeleteWidgetNode?: (node: PhiCmsContentWidgetNode) => void,
  onOpenInspectorWidgetNode?: (node: PhiCmsContentWidgetNode) => void,
  onOpenWiringWidgetNode?: (node: PhiCmsContentWidgetNode) => void,
  onUpdateWidgetNodeConfig?: (node: PhiCmsContentWidgetNode, configPatch: Record<string, unknown>) => void,
  resolveWidgetDragData?: (
    node: PhiCmsContentWidgetNode,
  ) => Omit<PhiStructureDragData, "getPreviewElement">,
  resolveWidgetDropTarget?: (
    node: PhiCmsContentWidgetNode,
  ) => PhiStructureDropTargetData,
  inheritedViewportFlags?: number | null,
  effectsLabels?: PhiEffectsWidgetLabels,
  demandControllerContext?: PhiBuilderDemandControllerContext,
  authoringCanvas?: PhiCmsWidgetAuthoringCanvas,
) {
  if (rootNode.kind === null) {
    return null;
  }

  const normalizedRootNode = normalizePhiBuilderRootNodeDraft(rootNode);
  if (normalizedRootNode.id == null) {
    return null;
  }
  const resolvedViewportFlags = intersectPhiInheritedViewportFlags(
    inheritedViewportFlags,
    normalizedRootNode.rootNodeConfig?.viewportFlags,
  );

  const syntheticRootNode = buildPhiBuilderRootLayoutRenderNode(
    { ...normalizedRootNode, id: normalizedRootNode.id },
    buildPhiBuilderRootNodeRenderConfig(normalizedRootNode, renderMode),
  );
  const previewTree = demandControllerContext?.tree ?? {
    page: buildPhiBuilderPreviewPageNode(null),
    regions: [],
    overlays: [],
    layoutNodes: [],
    contentWidgets: [],
  };

  const previewRuntime = {
    site: {
      id: -1,
      key: "preview",
      publicUrl: undefined,
      name: "Preview",
      hostname: null,
      availableLocales: [],
      theme: { mode: "light" },
    },
    locale: {
      current: "en",
    },
    area: "public",
    viewer: {
      access: "public",
      roleClaims: [],
      groupClaims: [],
      authorizationRevision: 0,
    },
  } as unknown as PhiBlockRuntime;

  const renderWidgetNode = (widget: PhiCmsContentWidgetNode) => {
    const renderableBlockConfig = mergeRenderableBlockDefaults(
      widget.config as Partial<PhiRenderableBlockBase> | null | undefined,
    );
    const widgetViewportFlags = intersectPhiInheritedViewportFlags(
      resolvedViewportFlags,
      widget.config.viewportFlags,
    );
    return (
      <PhiAuthoringWidgetLoader
        key={`widget-${widget.id}`}
        widget={widget}
        config={{ ...renderableBlockConfig, renderMode: "editor" }}
        slotSizePolicy={widgetDefinitionsByType.get(widget.widgetType)?.slotSizePolicy}
        demandControllerContext={demandControllerContext}
        renderUnavailable={renderMode === "editor" && onDeleteWidgetNode ? (diagnostic) => (
          /*
           * A Widget that cannot be drawn keeps the scaffold and loses everything in it but the way
           * out. Settings, wiring, effects and the drag handle all read the Widget's definition, which
           * is what is missing; the Inspector would open on geometry for something nobody can see.
           * What is left to do with such a Widget is to remove it -- or to switch its Module on, which
           * the notice says and which brings the Widget back with its stored config.
           *
           * The click is taken and goes nowhere: it must not reach the Layout underneath, which is
           * what made this Widget unremovable.
           */
          <PhiWidgetEffectsPreviewFrame
            key={`widget-${widget.id}`}
            kind="widget"
            blockId={widget.id}
            regionKey={regionKey}
            config={{ renderMode: "editor" }}
            title={widget.label ?? widget.widgetType}
            onSelect={() => undefined}
            tools={(
              <PhiLayoutDeleteButtonOverlay
                ariaLabel={`Delete ${widget.label ?? widget.widgetType}`}
                top={-10}
                bottom="auto"
                transform="translateY(-50%)"
                zIndex={40}
                nodeKind="widget"
                onDelete={() => onDeleteWidgetNode({ ...widget })}
              />
            )}
            style={{ position: "relative", zIndex: 30 }}
          >
            {diagnostic}
          </PhiWidgetEffectsPreviewFrame>
        ) : undefined}
      >
        {(plugin, definition) => {
          const resolvedConfig = plugin.parseConfig(widget.config ?? {}) as Record<string, unknown>;
          const widgetTypeTitle = plugin.title ?? widget.widgetType;
          const widgetTitle = widget.label ?? widgetTypeTitle;
          const widgetScaffoldLabel = formatPhiScaffoldLabel(widget.label, widgetTypeTitle);
          const parsedWidgetConfig = (resolvedConfig ?? {}) as Record<string, unknown>;
      const editorConfig = {
        ...renderableBlockConfig,
        ...parsedWidgetConfig,
        renderMode: "editor",
      };
      const authoring: PhiCmsWidgetAuthoringContext<Record<string, unknown>> | null =
        authoringCanvas
          ? {
              canvas: authoringCanvas,
              updateConfig:
                renderMode === "editor" && onUpdateWidgetNodeConfig
                  ? (configPatch) => onUpdateWidgetNodeConfig(widget, configPatch)
                  : undefined,
            }
          : null;
      const renderAuthoringWidget = resolvePhiAuthoringWidgetRenderer(plugin, definition);
      const renderedWidget = renderAuthoringWidget({
        widget,
        runtime: previewRuntime,
        tree: previewTree,
        config: editorConfig,
        authoring,
      });
      const renderedEditorTools = definition.renderPolicies.authoring === "custom"
        ? plugin.renderEditorTools?.({
            widget,
            runtime: previewRuntime,
            tree: previewTree,
            config: editorConfig,
            authoring,
          })
        : null;
      const renderedScaffoldTools = (
        <>
          {widgetViewportFlags === 0 ? <PhiViewportIntersectionDiagnostic /> : null}
          {renderedEditorTools}
          {onOpenWiringWidgetNode ? (
            <PhiSignalWiringToolButton onOpen={() => onOpenWiringWidgetNode({ ...widget })} />
          ) : null}
          <PhiWidgetEffectsToolButton
            effects={renderableBlockConfig.effects}
            target={{ kind: "widget", blockId: widget.id }}
            labels={effectsLabels}
            onChange={(effects: PhiRenderableBlockEffects) =>
              onUpdateWidgetNodeConfig?.(widget, { effects })
            }
          />
        </>
      );

      const renderedNode = isValidElement(renderedWidget)
        ? cloneElement(renderedWidget as ReactElement<Record<string, unknown>>, {
            "data-phi-widget-node": widget.widgetType,
          } as never)
        : (
            <div data-phi-widget-node={widget.widgetType}>
              {renderedWidget}
            </div>
          );
      const shouldWrapWidgetNode =
        renderMode === "editor" &&
        (
          typeof onDeleteWidgetNode === "function" ||
          typeof onOpenInspectorWidgetNode === "function" ||
          typeof onUpdateWidgetNodeConfig === "function"
        );

      if (!shouldWrapWidgetNode) {
        return (
          <PhiWidgetEffectsPreviewFrame
            key={`widget-${widget.id}`}
            kind="widget"
            slotSizePolicy={plugin.slotSizePolicy}
            surfacePolicy={definition.surface}
            blockId={widget.id}
            regionKey={regionKey}
            config={editorConfig as Partial<PhiRenderableBlockBase>}
            title={widgetTitle}
            scaffoldLabel={widgetScaffoldLabel}
            editorInteraction={plugin.editorInteraction}
          >
            {renderedNode}
          </PhiWidgetEffectsPreviewFrame>
        );
      }

      return (
        <PhiWidgetEffectsPreviewFrame
          key={`widget-${widget.id}`}
          kind="widget"
          slotSizePolicy={plugin.slotSizePolicy}
          surfacePolicy={definition.surface}
          blockId={widget.id}
          regionKey={regionKey}
          config={editorConfig as Partial<PhiRenderableBlockBase>}
          title={widgetTitle}
          scaffoldLabel={widgetScaffoldLabel}
          editorInteraction={plugin.editorInteraction}
          onSelect={
            onOpenInspectorWidgetNode
              ? () => onOpenInspectorWidgetNode({ ...widget })
              : undefined
          }
          dropTarget={resolveWidgetDropTarget?.(widget) ?? null}
          tools={onDeleteWidgetNode ? (
            <>
              {resolveWidgetDragData ? (
                <PhiLayoutDragButtonOverlay
                  ariaLabel={`Move ${widgetTitle}`}
                  nodeKind="widget"
                  dragData={resolveWidgetDragData(widget)}
                />
              ) : null}
              <PhiLayoutDeleteButtonOverlay
                ariaLabel={`Delete ${widgetTitle}`}
                onOpenInspector={
                  onOpenInspectorWidgetNode
                    ? () => onOpenInspectorWidgetNode({ ...widget })
                    : null
                }
                inspectorAriaLabel="Open widget inspector"
                top={-10}
                bottom="auto"
                transform="translateY(-50%)"
                zIndex={40}
                nodeKind="widget"
                leading={renderedScaffoldTools}
                onDelete={() => onDeleteWidgetNode({ ...widget })}
              />
            </>
          ) : null}
          style={{
            position: "relative",
            zIndex: 30,
          }}
        >
          {renderedNode}
        </PhiWidgetEffectsPreviewFrame>
      );
        }}
      </PhiAuthoringWidgetLoader>
    );
  };

  /**
   * The node's children, both kinds, in the order they were added.
   *
   * One collection with two shapes over it, the way the Site renderer already does it
   * (`buildRenderedChildEntries` in components/cms/phi-cms-layout-renderer.tsx). It was two
   * independent walks here, and they drifted: the flat one listed the Widgets only, so a Layout
   * dropped into the one kind that renders flat -- Content -- was written to the draft and never
   * drawn. Collecting once is what keeps the two answers about the same children the same.
   *
   * A Layout is drawn by the scaffold's own child renderer where there is one, and falls back to a
   * plain preview where there is not; that is what tells this apart from the Site renderer, which
   * always has the full runtime to hand.
   */
  const buildRenderedChildEntries = () =>
    [...syntheticRootNode.childLayouts, ...syntheticRootNode.childWidgets]
      .sort((left, right) => left.sortOrder - right.sortOrder || comparePhiCmsInstanceIds(left.id, right.id))
      .map((entry) => ({
        slotIndex: entry.slotIndex,
        rendered:
          "contentVersionId" in entry
            ? renderWidgetNode(entry)
            : renderChildLayoutNode
              ? renderChildLayoutNode(entry)
              : renderPhiRootNodePreview(resolveLayoutNodeRootProps(entry)),
      }));

  /** Flat, for a Layout with one content area rather than numbered slots. */
  const renderChildren = () => buildRenderedChildEntries().map((entry) => entry.rendered);

  /** Placed by slot, for a Layout whose slots are positions it draws into. */
  const renderSequentialSlotChildren = () =>
    buildRenderedChildEntries().reduce<ReactNode[]>((slots, entry) => {
      slots[entry.slotIndex] = entry.rendered;
      return slots;
    }, []);
  const rootRenderMode = renderMode === "preview" ? "preview" : renderMode === "editor" ? "editor" : "live";
  const renderRootNode = resolvePhiAuthoringLayoutRenderer(plugin, definition, rootRenderMode);
  const parseRootConfig = resolvePhiAuthoringLayoutConfigParser(plugin);

  if (!renderRootNode) {
    return <PhiCmsRenderDiagnostic issue={{
      code: "missing-renderer",
      kind: "layout",
      type: normalizedRootNode.typeKey,
      blockId: normalizedRootNode.id ?? null,
      moduleId: definition.ownerModuleId,
      detail: `The declared ${rootRenderMode} render policy has no client authoring implementation.`,
    }} />;
  }

  try {
    return renderRootNode({
      node: syntheticRootNode,
      runtime: {} as PhiBlockRuntime,
      tree: previewTree,
      config:
        (parseRootConfig?.(buildPhiBuilderRootNodeRenderConfig(normalizedRootNode, rootRenderMode)) ??
          plugin.parseConfig(buildPhiBuilderRootNodeRenderConfig(normalizedRootNode, rootRenderMode))),
      renderChildren,
      renderSequentialSlotChildren,
    });
  } catch (error) {
    return <PhiCmsRenderDiagnostic issue={{
      code: "render-failed",
      kind: "layout",
      type: normalizedRootNode.typeKey,
      blockId: normalizedRootNode.id ?? null,
      moduleId: definition.ownerModuleId,
      detail: error instanceof Error ? error.message : String(error),
    }} />;
  }
}

export function renderPhiRootNodeScaffold(
  rootNode: PhiBuilderRootNodeDraft & {
    regionKey: string;
    editSlotAnchor?: PhiAnchorWidgetPlacement | null;
  },
  onOpenInsert?: (
    options?: {
      defaultPickSection?: "layout" | "widget";
      allowWidgetSection?: boolean;
      slotIndex?: number;
      targetNodeId?: PhiCmsInstanceId | null;
    },
  ) => void,
  onOpenInspector?: (options?: {
    nodeId?: PhiCmsInstanceId | null;
    nodeKey?: string | null;
    nodeKind?: "layout" | "widget" | null;
    openWiring?: boolean;
  }) => void,
  onDeleteRootNode?: (options?: {
    nodeId?: PhiCmsInstanceId | null;
    nodeKey?: string | null;
    nodeKind?: "layout" | "widget" | null;
  }) => void,
  onUpdateWidgetNodeConfig?: (node: PhiCmsContentWidgetNode, configPatch: Record<string, unknown>) => void,
  onUpdateLayoutNodeConfig?: (node: PhiCmsLayoutRenderNode, configPatch: Record<string, unknown>) => void,
  options?: {
    effectsLabels?: PhiEffectsWidgetLabels;
    authoringToolsLabels?: PhiAuthoringToolsLabels;
    demandControllerContext?: PhiBuilderDemandControllerContextInput;
    authoringCanvas?: PhiCmsWidgetAuthoringCanvas;
    inheritedViewportFlags?: number | null;
    draggable?: boolean;
    resolveDragData?: (
      node: {
        nodeId: PhiCmsInstanceId;
        nodeKind: "layout" | "widget";
      },
      title: string,
    ) => Omit<PhiStructureDragData, "getPreviewElement">;
    resolveDropTarget?: (
      target: {
        parentLayoutNodeId: PhiCmsInstanceId;
        slotIndex: number;
      },
    ) => PhiStructureDropTargetData;
    resolveWidgetDropTarget?: (
      node: PhiCmsContentWidgetNode,
    ) => PhiStructureDropTargetData;
    renderInsertPicker?: (input: {
      trigger: ReactElement;
      slotIndex: number;
      targetNodeId: PhiCmsInstanceId;
    }) => ReactNode;
  },
) {
  if (rootNode.kind === null) {
    return null;
  }

  const regionKey = rootNode.regionKey;
  const normalizedRootNode = normalizePhiBuilderRootNodeDraft(rootNode);
  const rootGeometry = resolvePhiRenderableBlockGeometry(normalizedRootNode.rootNodeGeometry);
  if (normalizedRootNode.id == null) {
    return null;
  }
  const demandControllerTree = options?.demandControllerContext?.tree ?? (
    options?.demandControllerContext
      ? buildPhiBuilderRootNodeRenderableTree({
          rootNode: normalizedRootNode,
          regionType: options.demandControllerContext.regionType,
          renderMode: "editor",
        })
      : null
  );
  const demandControllerContext = options?.demandControllerContext && demandControllerTree
    ? { ...options.demandControllerContext, tree: demandControllerTree }
    : undefined;
  const rootTitle = normalizedRootNode.title ?? "Root";
  const rootPackageName = normalizedRootNode.packageName ?? normalizedRootNode.typeKey;
  const rootNodeEffects = mergeRenderableBlockDefaults(
    normalizedRootNode.rootNodeConfig as Partial<PhiRenderableBlockBase> | null | undefined,
  ).effects;
  const rootNodeRenderableConfig =
    (normalizedRootNode.rootNodeConfig ?? {}) as Partial<PhiRenderableBlockBase>;
  const resolvedViewportFlags = intersectPhiInheritedViewportFlags(
    options?.inheritedViewportFlags,
    rootNodeRenderableConfig.viewportFlags,
  );
  const syntheticRootNodeForUpdates = buildPhiBuilderRootLayoutRenderNode(
    { ...normalizedRootNode, id: normalizedRootNode.id },
    normalizedRootNode.rootNodeConfig ?? {},
  );
  const wrapRootScaffoldChild = (child: ReactNode) => (
    <PhiLayoutEffectsPreviewFrame
      kind="layout"
      blockId={normalizedRootNode.id ?? null}
      config={rootNodeRenderableConfig}
      explicitInlineSize={rootGeometry.explicitInline}
      explicitBlockSize={rootGeometry.explicitBlock}
    >
      {child}
    </PhiLayoutEffectsPreviewFrame>
  );
  const renderRootScaffoldToolbar = () => {
    if (typeof onDeleteRootNode !== "function") {
      return null;
    }

    const nodeKind = "layout" as const;

    return (
      <>
        {resolvedViewportFlags === 0 ? <PhiViewportIntersectionDiagnostic /> : null}
        {options?.draggable && options.resolveDragData ? (
          <PhiLayoutDragButtonOverlay
            ariaLabel={`Move ${rootTitle}`}
            nodeKind={nodeKind}
            dragData={options.resolveDragData(
              {
                nodeId: normalizedRootNode.id!,
                nodeKind,
              },
              rootTitle,
            )}
          />
        ) : null}
        <PhiLayoutDeleteButtonOverlay
          leading={
            typeof onUpdateLayoutNodeConfig === "function" ? (
              <>
                {onOpenInspector ? (
                  <PhiSignalWiringToolButton
                    onOpen={() => onOpenInspector({
                      nodeId: normalizedRootNode.id ?? null,
                      nodeKey: normalizedRootNode.typeKey,
                      nodeKind,
                      openWiring: true,
                    })}
                  />
                ) : null}
                <PhiWidgetEffectsToolButton
                  effects={rootNodeEffects}
                  target={{ kind: "layout", blockId: normalizedRootNode.id ?? null }}
                  labels={options?.effectsLabels}
                  onChange={(effects: PhiRenderableBlockEffects) =>
                    onUpdateLayoutNodeConfig(syntheticRootNodeForUpdates, { effects })
                  }
                />
              </>
            ) : null
          }
          onOpenInspector={
            onOpenInspector
              ? () =>
                  onOpenInspector({
                    nodeId: normalizedRootNode.id ?? null,
                    nodeKey: normalizedRootNode.typeKey,
                    nodeKind: normalizedRootNode.kind,
                  })
              : null
          }
          inspectorAriaLabel="Open layout inspector"
          nodeKind={nodeKind}
          onDelete={() =>
            onDeleteRootNode({
              nodeId: normalizedRootNode.id ?? null,
              nodeKey: normalizedRootNode.typeKey,
              nodeKind: normalizedRootNode.kind,
            })
          }
        />
      </>
    );
  };
  const renderRootDrawer = (
    child: ReactNode,
    definitionTitle?: string | null,
  ) => (
    <PhiEditScaffoldDrawer
      className="phi-builder-root-scaffold"
      kind="layout"
      nodeId={normalizedRootNode.id!}
      regionKey={regionKey}
      title={rootTitle}
      scaffoldLabel={formatLayoutScaffoldLabel(
        normalizedRootNode.typeKey,
        normalizedRootNode.kind,
        definitionTitle,
        normalizedRootNode.title,
      )}
      packageName={rootPackageName}
      style={
        {
          ...resolvePhiRootScaffoldProperties(rootGeometry),
        } as React.CSSProperties & Record<`--${string}`, string>
      }
      onClick={
        onOpenInspector
          ? () =>
              onOpenInspector({
                nodeId: normalizedRootNode.id ?? null,
                nodeKey: normalizedRootNode.typeKey,
                nodeKind: normalizedRootNode.kind,
              })
          : undefined
      }
      chrome={renderRootScaffoldToolbar()}
    >
      {wrapRootScaffoldChild(child)}
    </PhiEditScaffoldDrawer>
  );

  /*
   * A nested Layout's frame states its policy on the element the parent Layout sizes its slot by.
   *
   * It was looked up inside that element, which is too late: the parent reads the element's props
   * before it renders, found a Layout with no policy, took the Layout default -- fill both ways -- and
   * let the slot grow and shrink in its column. A Grid of cards in a Flex was squeezed below its
   * content on the canvas and the cards ran out of their scaffold, while the page laid it out at its
   * content height, as its `fill-inline` says.
   */
  const renderChildLayoutNodeWith = (
    resolveLayoutDefinition: (type: string) => PhiAuthoringLayoutDefinition | null,
  ) => function renderChildLayoutNode(node: PhiCmsLayoutRenderNode) {
    const nodeKind = "layout" as const;
    const rootProps = resolveLayoutNodeRootProps(node);
    const rootPropsGeometry = resolvePhiRenderableBlockGeometry(
      normalizePhiBuilderRootNodeDraft(rootProps).rootNodeGeometry,
    );
    return (
      <PhiLayoutEffectsPreviewFrame
        kind={nodeKind}
        slotSizePolicy={resolveLayoutDefinition(resolvePhiAuthoringLayoutType(node.widgetType))?.slotSizePolicy}
        blockId={node.id}
        config={node.config as Partial<PhiRenderableBlockBase>}
        explicitInlineSize={rootPropsGeometry.explicitInline}
        explicitBlockSize={rootPropsGeometry.explicitBlock}
      >
        {renderPhiRootNodeScaffold(
          { ...rootProps, regionKey },
          (options) =>
            onOpenInsert?.({
              ...options,
              slotIndex: options?.slotIndex ?? 0,
              targetNodeId: node.id,
            }),
          (options) =>
            onOpenInspector?.({
              nodeId: options?.nodeId ?? node.id,
              nodeKey: options?.nodeKey ?? node.widgetType,
              nodeKind: options?.nodeKind ?? nodeKind,
              openWiring: options?.openWiring,
            }),
          (options) =>
            onDeleteRootNode?.({
              nodeId: options?.nodeId ?? node.id,
              nodeKey: options?.nodeKey ?? node.widgetType,
              nodeKind: options?.nodeKind ?? nodeKind,
            }),
          onUpdateWidgetNodeConfig,
          onUpdateLayoutNodeConfig,
          {
            effectsLabels: options?.effectsLabels,
            /*
             * The canvas and the tool captions travel down with the recursion.
             *
             * A nested Layout is drawn by this same function, and what it is not handed it cannot hand
             * on. Without the canvas every Widget below it is rendered with `authoring: null`, so its
             * editor comes up read-only, the scaffold's click finds no text target in it and authoring
             * cannot be entered at all -- a Widget one Layout deeper was editable through the Inspector
             * only. Without the captions the nested scaffold's own provider resets the Builder's tools
             * to their default English.
             */
            authoringToolsLabels: options?.authoringToolsLabels,
            authoringCanvas: options?.authoringCanvas,
            demandControllerContext,
            inheritedViewportFlags: resolvedViewportFlags,
            draggable: true,
            resolveDragData: options?.resolveDragData,
            resolveDropTarget: options?.resolveDropTarget,
            resolveWidgetDropTarget: options?.resolveWidgetDropTarget,
            renderInsertPicker: options?.renderInsertPicker,
          },
        )}
      </PhiLayoutEffectsPreviewFrame>
    );
  };

  /*
   * A Layout that cannot be drawn, framed like one that can: the drawer takes the click, so it stops at
   * this Layout instead of selecting its parent, and its only tool removes it. Removing a Layout takes
   * what is in it along, as it does from a Layout that draws.
   */
  const renderUnavailableRoot = typeof onDeleteRootNode === "function" && normalizedRootNode.id != null
    ? (diagnostic: ReactNode) => (
        <PhiEditScaffoldDrawer
          className="phi-builder-root-scaffold"
          kind="layout"
          nodeId={normalizedRootNode.id!}
          regionKey={regionKey}
          title={rootTitle}
          scaffoldLabel={formatLayoutScaffoldLabel(
            normalizedRootNode.typeKey,
            normalizedRootNode.kind,
            null,
            normalizedRootNode.title,
          )}
          onClick={() => undefined}
          chrome={(
            <PhiLayoutDeleteButtonOverlay
              ariaLabel={`Delete ${rootTitle}`}
              nodeKind="layout"
              onDelete={() => onDeleteRootNode({
                nodeId: normalizedRootNode.id ?? null,
                nodeKey: normalizedRootNode.typeKey,
                nodeKind: normalizedRootNode.kind,
              })}
            />
          )}
        >
          {diagnostic}
        </PhiEditScaffoldDrawer>
      )
    : undefined;

  const scaffold = (
    <PhiAuthoringLayoutLoader
      type={normalizedRootNode.typeKey}
      kind="layout"
      blockId={normalizedRootNode.id ?? -1}
      renderUnavailable={renderUnavailableRoot}
    >
      {(plugin, definition, widgetDefinitionsByType, resolveLayoutDefinition) => {
        const rendered = resolvePhiRootNodeRenderedBody(
          normalizedRootNode,
          "editor",
          plugin,
          definition,
          widgetDefinitionsByType,
          regionKey,
          renderChildLayoutNodeWith(resolveLayoutDefinition),
          onDeleteRootNode
            ? (widget) =>
                onDeleteRootNode({
                  nodeId: widget.id,
                  nodeKey: widget.widgetType,
                  nodeKind: "widget",
                })
            : undefined,
          onOpenInspector
            ? (widget) =>
                onOpenInspector({
                  nodeId: widget.id,
                  nodeKey: widget.widgetType,
                  nodeKind: "widget",
                })
            : undefined,
          onOpenInspector
            ? (widget) =>
                onOpenInspector({
                  nodeId: widget.id,
                  nodeKey: widget.widgetType,
                  nodeKind: "widget",
                  openWiring: true,
                })
            : undefined,
          onUpdateWidgetNodeConfig,
          options?.resolveDragData
            ? (widget) =>
                options.resolveDragData!(
                  {
                    nodeId: widget.id,
                    nodeKind: "widget",
                  },
                  widget.label ?? widget.widgetType,
                )
            : undefined,
          options?.resolveWidgetDropTarget,
          options?.inheritedViewportFlags,
          options?.effectsLabels,
          demandControllerContext,
          options?.authoringCanvas,
        );

        if (!isValidElement(rendered)) {
          return renderRootDrawer(rendered, definition.title);
        }

        const rootNodeRenderConfig = buildPhiBuilderRootNodeRenderConfig(normalizedRootNode, "editor");

        return renderRootDrawer(
          cloneElement(rendered as ReactElement<Record<string, unknown>>, {
            anchor: rootNodeRenderConfig.anchor,
            editSlotAction: (
              _slotIndex: number,
              options?: { defaultPickSection?: "layout" | "widget"; allowWidgetSection?: boolean; slotIndex?: number },
            ) =>
              onOpenInsert?.({
                ...options,
                slotIndex: options?.slotIndex ?? _slotIndex,
                targetNodeId: normalizedRootNode.id,
              }),
            editSlotTitleAction: (slotIndex: number, title: string) =>
              onUpdateLayoutNodeConfig?.(
                syntheticRootNodeForUpdates,
                buildSlotTitlesPatch(normalizedRootNode.rootNodeConfig, slotIndex, title),
              ),
            editSlotAnchor: resolveRootNodeEditSlotAnchor(rootNode),
            editRenderInsertControl: (control: PhiLayoutEditInsertControl) =>
              renderPhiLayoutInsertControl(
                control,
                options?.resolveDropTarget,
                normalizedRootNode.id,
                options?.renderInsertPicker,
              ),
            editRenderTitleControl: renderPhiLayoutTitleControl,
            padding: normalizedRootNode.rootNodePadding?.padding ?? undefined,
            paddingTop: normalizedRootNode.rootNodePadding?.paddingTop ?? undefined,
            paddingRight: normalizedRootNode.rootNodePadding?.paddingRight ?? undefined,
            paddingBottom: normalizedRootNode.rootNodePadding?.paddingBottom ?? undefined,
            paddingLeft: normalizedRootNode.rootNodePadding?.paddingLeft ?? undefined,
            // The Canvas draws the Surface the page will, through the Layout's own chrome.
            surface: normalizedRootNode.rootNodeSurface ?? undefined,
          } as never),
          definition.title,
        );
      }}
    </PhiAuthoringLayoutLoader>
  );

  return (
    <PhiAuthoringToolsLabelsProvider labels={options?.authoringToolsLabels}>
      <PhiBuilderPageReferencesProvider>{scaffold}</PhiBuilderPageReferencesProvider>
    </PhiAuthoringToolsLabelsProvider>
  );
}

function renderPhiRootNodePreview(
  rootNode: PhiBuilderRootNodeDraft & {
    editSlotAnchor?: PhiAnchorWidgetPlacement | null;
  },
) {
  const normalizedRootNode = normalizePhiBuilderRootNodeDraft(rootNode);
  const rootGeometry = resolvePhiRenderableBlockGeometry(normalizedRootNode.rootNodeGeometry);

  return (
    <PhiSlotChildFrame
      className="phi-builder-root-scaffold__slot"
      kind={resolveRootNodeSlotChildKind(normalizedRootNode.kind)}
      blockId={normalizedRootNode.id ?? null}
      explicitInlineSize={rootGeometry.explicitInline}
      explicitBlockSize={rootGeometry.explicitBlock}
      config={normalizedRootNode.rootNodeConfig as Partial<PhiRenderableBlockBase> | null | undefined}
    >
      <PhiAuthoringLayoutLoader
        type={normalizedRootNode.typeKey}
        kind="layout"
        blockId={normalizedRootNode.id ?? null}
      >
        {(plugin, definition, widgetDefinitionsByType) => {
          const rendered = resolvePhiRootNodeRenderedBody(
            normalizedRootNode,
            "preview",
            plugin,
            definition,
            widgetDefinitionsByType,
            null,
          );
          if (rendered == null) {
            return null;
          }

          const rootNodeRenderConfig = buildPhiBuilderRootNodeRenderConfig(normalizedRootNode, "preview");
          return normalizedRootNode.kind !== "widget" && isValidElement(rendered)
            ? cloneElement(rendered as ReactElement<Record<string, unknown>>, {
                anchor: rootNodeRenderConfig.anchor,
                editSlotAnchor: resolveRootNodeEditSlotAnchor(rootNode),
                padding: normalizedRootNode.rootNodePadding?.padding ?? undefined,
                paddingTop: normalizedRootNode.rootNodePadding?.paddingTop ?? undefined,
                paddingRight: normalizedRootNode.rootNodePadding?.paddingRight ?? undefined,
                paddingBottom: normalizedRootNode.rootNodePadding?.paddingBottom ?? undefined,
                paddingLeft: normalizedRootNode.rootNodePadding?.paddingLeft ?? undefined,
                surface: normalizedRootNode.rootNodeSurface ?? undefined,
              } as never)
            : rendered;
        }}
      </PhiAuthoringLayoutLoader>
    </PhiSlotChildFrame>
  );
}
