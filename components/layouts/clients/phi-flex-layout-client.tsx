import { isValidElement, type CSSProperties, type ReactNode } from "react";
import {
  normalizePhiCssSize,
  resolvePhiFlexAxisAlignment,
  phiPlacementFromWord,
  resolvePhiSlotPlacementMargins,
} from "../phi-layout-contract";
import { resolvePhiLayoutSlotChildSizing } from "./phi-layout-anchored-overlay";
import { resolvePhiLayoutDefaults } from "../../../helpers/cms-layout-defaults";
import {
  resolvePhiBaseLayoutChrome,
  resolvePhiBaseLayoutSlotStates,
  type PhiBaseLayoutProps,
} from "../phi-layout-view-model";
import type { PhiAnchorWidgetPlacement } from "../../controls/phi-anchor-control-contract";
import {
  isPhiLayoutAuthoringRender,
  phiLayoutDebugLayerMarker,
  phiLayoutSlotClassName,
  phiLayoutSlotContentMarker,
} from "../../../helpers/layout-authoring-markers";
import { PhiLayoutSurfaceBox } from "../phi-layout-surface-box";
import { PHI_CMS_MAX_LAYOUT_SLOTS } from "../../../constants/cms-layout-types";
import { phiSlotContainerAttributes } from "../../../helpers/block-geometry-profiles";

type PhiFlexLayoutDistribution = "anchor" | "between" | "around" | "evenly";

/**
 * The Flex Layout, in a row or -- as `layoutKind: "verticalflex"` -- in a column.
 *
 * The column used to be a second component of its own, 105 lines the same as this one and the rest a
 * copy that had drifted; this one already branched on the axis everywhere it matters. The row's
 * distribution, wrapping and separators are the row's; the column states gap and anchor.
 */
export type PhiFlexLayoutProps = Omit<PhiBaseLayoutProps, "slots"> & {
  slots: ReactNode[];
  gap?: CSSProperties["gap"];
  distribution?: PhiFlexLayoutDistribution;
  wrap?: boolean | CSSProperties["flexWrap"];
  verticalSeparators?: boolean;
  separatorBeforeFirst?: boolean;
  separatorSpan?: CSSProperties["width"];
  editSlotAnchor?: PhiAnchorWidgetPlacement | null;
  style?: CSSProperties;
};

export function PhiFlexLayout({
  slots,
  ...layoutProps
}: PhiFlexLayoutProps) {
  // Named fields rather than the rest object: handing the compiler a whole rest object makes every
  // value later destructured out of it look like it may change, which costs the component its memoization.
  const isAuthoringRender = isPhiLayoutAuthoringRender({
    editSlotAction: layoutProps.editSlotAction,
    editSlotLabels: layoutProps.editSlotLabels,
    capabilities: layoutProps.capabilities,
    renderMode: layoutProps.renderMode,
  });
  const resolvedVertical = layoutProps.layoutKind === "verticalflex";
  const layoutDefaults = resolvePhiLayoutDefaults(resolvedVertical ? "verticalflex" : "flex");
  const {
    layoutKind = "flex",
    gap = layoutDefaults.gap as number | string,
    distribution = (layoutDefaults.distribution as PhiFlexLayoutDistribution | undefined) ?? "anchor",
    wrap = layoutDefaults.wrap as boolean | CSSProperties["flexWrap"] | undefined,
    verticalSeparators = false,
    separatorBeforeFirst = false,
    separatorSpan = layoutDefaults.separatorSpan as number | string,
    editSlotAnchor,
    renderMode,
    padding,
    paddingTop,
    paddingRight,
    paddingBottom,
    paddingLeft,
    surface,
    editSlotAction,
    editRenderInsertControl,
    editSlotLabels,
    style,
    labelEnd,
  } = layoutProps;
  const resolvedSlotStates = resolvePhiBaseLayoutSlotStates(slots.length, layoutProps.initialSlotStates);
  const resolvedGap = normalizePhiCssSize(gap) ?? (layoutDefaults.gap as number | string);
  const resolvedRenderMode = renderMode ?? "live";
  const isEditMode = resolvedRenderMode === "editor";
  const {
    style: resolvedLayoutStyle,
    ground,
    hasExplicitLayoutBackground,
  } = resolvePhiBaseLayoutChrome({
    labelEnd,
    padding,
    paddingTop,
    paddingRight,
    paddingBottom,
    paddingLeft,
    surface,
  });

  const resolvedSeparatorSpan = normalizePhiCssSize(separatorSpan) ?? "75%";
  const resolvedSeparatorCrossSize =
    typeof resolvedSeparatorSpan === "string" ? `max(${resolvedSeparatorSpan}, 1rem)` : resolvedSeparatorSpan;
  const resolvedFlowAlignment = resolvePhiFlexAxisAlignment(editSlotAnchor, resolvedVertical);
  const resolvedJustifyContent =
    distribution === "between"
      ? "space-between"
      : distribution === "around"
        ? "space-around"
        : distribution === "evenly"
          ? "space-evenly"
          : resolvedFlowAlignment.justifyContent;
  const resolvedWrap = wrap === true ? "wrap" : wrap === false ? "nowrap" : wrap;

  const separatorStyle = resolvedVertical
    ? {
        width: resolvedSeparatorCrossSize,
        minWidth: resolvedSeparatorCrossSize,
        maxWidth: resolvedSeparatorCrossSize,
        height: 1,
        minHeight: 1,
        maxHeight: 1,
        alignSelf: "center" as const,
        backgroundColor: "var(--phi-color-border-secondary)",
        boxShadow: "inset 0 0 0 1px var(--phi-color-border-secondary)",
        pointerEvents: "none" as const,
      }
    : {
        width: 1,
        minWidth: 1,
        maxWidth: 1,
        height: resolvedSeparatorCrossSize,
        minHeight: resolvedSeparatorCrossSize,
        maxHeight: resolvedSeparatorCrossSize,
        alignSelf: "center" as const,
        marginInline: 0,
        backgroundColor: "var(--phi-color-border-secondary)",
        boxShadow: "inset 0 0 0 1px var(--phi-color-border-secondary)",
        pointerEvents: "none" as const,
      };

  const renderSeparator = (key: string) => (
    <div
      key={key}
      style={{
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: "auto",
        minWidth: 0,
        minHeight: 0,
        ...(resolvedVertical
          ? {
              width: "100%",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
            }
          : {
              alignSelf: "stretch",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
            }),
      }}
    >
      <div aria-hidden="true" data-phi-flex-separator="true" style={separatorStyle} />
    </div>
  );

  function isFlexSeparatorChild(child: ReactNode) {
    return isValidElement(child) && (child.props as { "data-phi-flex-separator"?: unknown })["data-phi-flex-separator"] === "true";
  }

  function isRenderableSlotChild(child: ReactNode) {
    return child !== null && child !== undefined && child !== false;
  }

  /*
   * Whether a content child takes the rest of the main axis. A child does when it states `rest` and still
   * fills that axis (a stated size makes the axis `fixed`). Where any does, the others that fill the main
   * axis keep their content size on it, so the rest is shared among those that took it and nobody else.
   */
  const mainAxisHasRestTaker = slots.some((child, index) => {
    if (!isRenderableSlotChild(child) || isFlexSeparatorChild(child)) {
      return false;
    }
    if ((resolvedSlotStates[index] ?? "expanded") !== "expanded") {
      return false;
    }
    const sizing = resolvePhiLayoutSlotChildSizing(child);
    return sizing.takesRest && (resolvedVertical ? sizing.stretchesBlock : sizing.stretchesInline);
  });

  /*
   * A live slot says it is one, for `styles/layout.css`: a slot whose child draws nothing at the moment --
   * a frame without content, a node whose condition does not hold in the browser -- is taken out of the
   * row or column there, and the gap with it (LAYOUTING.md, "Slots"). Only CSS decides, so the slot is
   * back, gap and all, the moment the child draws something. The Builder and a Preview keep every slot.
   */
  const liveSlotMarker = resolvedRenderMode === "live" ? "true" : undefined;

  const renderSlotChild = (child: ReactNode, index: number) => {
    if (isFlexSeparatorChild(child)) {
      return child;
    }

    const slotState = resolvedSlotStates[index] ?? "expanded";
    if (slotState === "hidden") {
      return null;
    }

    const slotSizing = resolvePhiLayoutSlotChildSizing(child);
    const collapsedStyle = slotState === "collapsed"
      ? {
          width: 0,
          minWidth: 0,
          maxWidth: 0,
          height: 0,
          minHeight: 0,
          maxHeight: 0,
          flexBasis: 0,
          flexGrow: 0,
          flexShrink: 0,
          overflow: "hidden",
          opacity: 0,
          pointerEvents: "none" as const,
        }
      : {};

    if (resolvedVertical) {
      const shouldFillMainAxis = slotSizing.stretchesBlock && (!mainAxisHasRestTaker || slotSizing.takesRest);
      const shouldFillCrossAxis = slotSizing.stretchesInline;
      return (
        <div
          key={`content-${index}`}
          className={phiLayoutSlotClassName(isAuthoringRender)}
          data-phi-layout-has-content={phiLayoutSlotContentMarker(isAuthoringRender, true)}
          style={{
            flexGrow: shouldFillMainAxis ? 1 : 0,
            flexShrink: shouldFillMainAxis ? 1 : 0,
            flexBasis: "auto",
            ...collapsedStyle,
            width: shouldFillCrossAxis ? "100%" : undefined,
            /*
             * No `height: 100%` on the main axis: filling it is `flex-grow`'s job. A percentage here is
             * the flex basis, and once the column's height is known -- the sum of its slots' content,
             * from the intrinsic pass -- every filling slot would start at the whole column and be
             * shrunk back in equal shares, cutting each below its content so it ran into the next.
             * From content, a slot only grows into room that is left over.
             */
            minWidth: 0,
            minHeight: 0,
            alignSelf: shouldFillCrossAxis ? "stretch" : undefined,
            display: "flex",
            flexDirection: "column",
            /*
             * The slot carries the Layout's own cross-axis alignment, because the slot is scaffolding and
             * the anchor is about the content. A slot is as wide as what it holds wants to be, and a child
             * that caps its width -- a column of copy at a readable measure -- is narrower than that: it
             * then stands at the left edge of a centred slot, which reads as "not centred" and is.
             *
             * Except where the child fills, which has to be stretched: `width: 100%` inside a shrink-to-fit
             * box is circular and resolves to zero, and a centred flex item is shrink-to-fit. That is not
             * a reason to give up the placement, though -- a filling child that also caps itself leaves
             * room over, and the placement margins put it in the middle of that room
             * instead. Stretching and placing are two jobs, and `align-items` can only do one of them.
             */
            alignItems: shouldFillCrossAxis ? "stretch" : resolvedFlowAlignment.alignItems,
            /*
             * And the block axis the same way: a slot that grows into a column of definite height holds
             * a child that may cap its height below it, and the slot is a flex column, so the child's
             * block margins place it where the column's own `justify-content` would have put a slot.
             */
            ...resolvePhiSlotPlacementMargins({
              inline: shouldFillCrossAxis ? phiPlacementFromWord(resolvedFlowAlignment.alignItems) : null,
              block: shouldFillMainAxis ? phiPlacementFromWord(resolvedJustifyContent) : null,
            }),
          } as CSSProperties}
          data-phi-flex-slot={liveSlotMarker}
        >
          {child}
        </div>
      );
    }

    const shouldFillMainAxis = slotSizing.stretchesInline && (!mainAxisHasRestTaker || slotSizing.takesRest);
    const shouldFillCrossAxis = slotSizing.stretchesBlock;
    const minMainSize = slotSizing.minInlineSize;
    const maxMainSize = slotSizing.maxInlineSize;
    const minCrossSize = slotSizing.minBlockSize;
    const shouldWrap = resolvedWrap != null && resolvedWrap !== "nowrap";
    const usesMinMainBasis = shouldWrap && minMainSize != null;
    const canShrinkWithinMax = shouldWrap && maxMainSize != null;
    /*
     * A child that is its own content on the main axis gives way in a row that does not wrap, but no
     * further than its content can go (`min-width: auto`, or the minimum it states): a text wraps inside
     * the room the row has left, while a picture of a set width or a label kept on one line has nothing
     * to give and stays as it is. Held at its content size it ran past the row's edge instead -- a page
     * title beside an icon, on a phone. A child with a width of its own keeps it, and in a row that wraps
     * a child moves to the next line rather than giving way. A collapsed slot is as narrow as nothing.
     */
    const givesWayToContent = slotState === "expanded" && !shouldWrap &&
      !slotSizing.stretchesInline && !slotSizing.hasExplicitWidth;
    const flexBasis =
      usesMinMainBasis
        ? minMainSize
        : shouldFillMainAxis
          ? 0
          : "auto";
    /*
     * The block axis is the row's cross axis: a slot stretched to the row's height holds a child that may
     * cap its height below it, and the slot is a flex column, so the child's block margins place it.
     */
    const slotPlacementMargins = resolvePhiSlotPlacementMargins({
      inline: shouldFillMainAxis ? phiPlacementFromWord(resolvedJustifyContent) : null,
      block: shouldFillCrossAxis ? phiPlacementFromWord(resolvedFlowAlignment.alignItems) : null,
    });

    return (
      <div
        key={`content-${index}`}
        className={phiLayoutSlotClassName(isAuthoringRender)}
        data-phi-layout-has-content={phiLayoutSlotContentMarker(isAuthoringRender, true)}
        style={{
          flexGrow: shouldFillMainAxis ? 1 : 0,
          flexShrink: shouldFillMainAxis || usesMinMainBasis || canShrinkWithinMax || givesWayToContent ? 1 : 0,
          flexBasis,
          ...collapsedStyle,
          height: shouldFillCrossAxis ? "100%" : undefined,
          minWidth: minMainSize ?? (givesWayToContent ? "auto" : 0),
          minHeight: minCrossSize ?? 0,
          maxWidth: maxMainSize,
          /*
           * No cap on the cross axis: the child caps itself, and a slot stretched to the row's height
           * holds the room its block margins place it in. A slot capped at the child's maximum and
           * stretched stood at the top of the row whatever the anchor said.
           */
          alignSelf: shouldFillCrossAxis ? "stretch" : undefined,
          display: "flex",
          flexDirection: "column",
          /*
           * The inline placement again, as the margins a child that fills and caps itself is moved by.
           * In a row the inline axis is the main one, so a slot that grows and holds a capped child
           * places it by the Layout's `justify-content`. A slot that does not grow is as wide as its
           * child and states `0`, which is what stops a Flex Vertical further up from placing this
           * Layout's children.
           */
          ...slotPlacementMargins,
        } as CSSProperties}
        data-phi-flex-slot={liveSlotMarker}
      >
        {child}
      </div>
    );
  };

  const renderableSlots = slots
    .map((child, index) => ({ child, index }))
    .filter(({ child, index }) => isRenderableSlotChild(child) && (resolvedSlotStates[index] ?? "expanded") !== "hidden");

  const contentChildren =
    verticalSeparators || separatorBeforeFirst
      ? renderableSlots.flatMap(({ child, index }, visibleIndex) => {
          const parts: ReactNode[] = [];

          if (visibleIndex === 0) {
            if (separatorBeforeFirst) {
              parts.push(renderSeparator("separator-before-first"));
            }
          } else if (verticalSeparators) {
            parts.push(renderSeparator(`separator-${index}`));
          }

          parts.push(renderSlotChild(child, index));
          return parts;
        })
      : renderableSlots.map(({ child, index }) => renderSlotChild(child, index));
  const renderedContentChildren = contentChildren;
  const insertAfterSlotIndex = slots.length;
  const insertButton =
    isEditMode && editSlotAction && editRenderInsertControl && insertAfterSlotIndex < PHI_CMS_MAX_LAYOUT_SLOTS ? (
      <div
        key="insert"
        className={phiLayoutSlotClassName(isAuthoringRender)}
        data-phi-layout-has-content={phiLayoutSlotContentMarker(isAuthoringRender, false)}
        style={{
          flexGrow: 0,
          flexShrink: 0,
          flexBasis: "auto",
          minWidth: 0,
          minHeight: 0,
        }}
      >
        {editRenderInsertControl({
          presentation: "inline",
          slotIndex: insertAfterSlotIndex,
          label: editSlotLabels?.[insertAfterSlotIndex],
          onInsert: (targetSlotIndex) =>
            editSlotAction(targetSlotIndex, {
              defaultPickSection: "widget",
              allowWidgetSection: true,
              slotIndex: targetSlotIndex,
            }),
        })}
      </div>
    ) : null;

  /*
   * The room a profiled child is offered is the row or the column: a slot that does not grow is as wide
   * as its content, and a box whose width comes from its content cannot be a size container.
   */
  const queriesRoom = renderableSlots.some(({ child }) =>
    !isFlexSeparatorChild(child) && resolvePhiLayoutSlotChildSizing(child).queriesRoom);

  const resolvedStyle: CSSProperties = {
    position: "relative",
    ...resolvedLayoutStyle,
    minWidth: 0,
    minHeight: 0,
    ...style,
  };

  return (
    <PhiLayoutSurfaceBox
      blockId={layoutProps.blockId}
      surface={surface}
      ground={ground}
      data-layout-kind={layoutKind}
      data-layout-axis={resolvedVertical ? "vertical" : "horizontal"}
      {...phiSlotContainerAttributes(queriesRoom)}
      className="phi-layout"
      data-phi-block-render-mode={resolvedRenderMode}
      data-phi-layout-debug-layer={phiLayoutDebugLayerMarker(isAuthoringRender)}
      data-phi-layout-has-explicit-layout-background={hasExplicitLayoutBackground ? "true" : "false"}
      style={{
        display: "flex",
        flexDirection: resolvedVertical ? "column" : "row",
        alignItems: resolvedFlowAlignment.alignItems,
        justifyContent: resolvedJustifyContent,
        flexWrap: resolvedWrap,
        gap: resolvedGap,
        ...resolvedStyle,
      }}
    >
      {renderedContentChildren}
      {insertButton}
    </PhiLayoutSurfaceBox>
  );
}
