import type { CSSProperties, ReactNode } from "react";

import {
  normalizePhiCssSize,
  resolvePhiLayoutBox,
  phiFlexPlacementWord,
  resolvePhiPlacement,
  resolvePhiSlotPlacementMargins,
  type PhiLayoutEditRenderInsertControl,
} from "../phi-layout-contract";
import { resolvePhiBaseLayoutChrome, type PhiBaseLayoutProps } from "../phi-layout-view-model";
import { resolvePhiLayoutDefaults } from "../../../helpers/cms-layout-defaults";
import { PHI_CMS_THREE_COLUMN_LAYOUT_SLOTS } from "../../../constants/cms-layout-types";
import {
  PHI_CMS_THREE_COLUMN_DEFAULT_SIDE_SHARE,
  type PhiCmsThreeColumnSideShare,
} from "../../../constants/cms-layout-proportions";
import type { PhiAnchorWidgetPlacement } from "../../controls/phi-anchor-control-contract";
import type {
  PhiRenderableBlockResponsiveSize,
  PhiRenderableBlockSize,
} from "../../../types";
import {
  isPhiLayoutAuthoringRender,
  phiLayoutDebugLayerMarker,
  phiLayoutSlotClassName,
  phiLayoutSlotContentMarker,
} from "../../../helpers/layout-authoring-markers";
import { PhiLayoutSurfaceBox } from "../phi-layout-surface-box";
import { resolvePhiLayoutSlotChildSizing } from "./phi-layout-anchored-overlay";
import {
  omitPhiBlockProfiledDeclarations,
  phiSlotContainerAttributes,
} from "../../../helpers/block-geometry-profiles";

const PHI_THREE_COLUMN_LAYOUT_DEFAULTS = resolvePhiLayoutDefaults("threecol");

export type PhiThreeColumnLayoutProps = Pick<
  PhiBaseLayoutProps,
  | "blockId"
  | "gap"
  | "surface"
  | "renderMode"
  | "zIndex"
  | "layoutKind"
  | "labelEnd"
  | "padding"
  | "paddingTop"
  | "paddingRight"
  | "paddingBottom"
  | "paddingLeft"
  | "editSlotAction"
  | "editRenderInsertControl"
  | "style"
> & {
  slots: ReactNode[];
  balancedSides?: boolean;
  /** What each balanced side takes of the row, in percent; the middle takes the rest. Default 25. */
  sideShare?: PhiCmsThreeColumnSideShare;
  wrap?: boolean | CSSProperties["flexWrap"];
  align?: CSSProperties["alignItems"];
  justify?: CSSProperties["justifyContent"];
  leftWidth?: CSSProperties["width"];
  middleWidth?: CSSProperties["width"];
  rightWidth?: CSSProperties["width"];
  size?: PhiRenderableBlockResponsiveSize | null;
  minSize?: PhiRenderableBlockResponsiveSize | null;
  maxSize?: PhiRenderableBlockResponsiveSize | null;
  collapsedSizeHint?: PhiRenderableBlockSize | null;
  editSlotAnchor?: PhiAnchorWidgetPlacement | null;
};

function renderColumn(
  isAuthoringRender: boolean,
  key: string,
  child: ReactNode,
  width: CSSProperties["width"] | undefined,
  flex: string,
  anchor: PhiAnchorWidgetPlacement | null | undefined,
  slotRole: "left" | "middle" | "right",
  editSlotAction?: PhiThreeColumnLayoutProps["editSlotAction"],
  editRenderInsertControl?: PhiLayoutEditRenderInsertControl,
  slotIndex?: number,
  label?: ReactNode,
  showInsertButton?: boolean,
) {
  const resolvedWidth = normalizePhiCssSize(width);
  const hasContent = child !== null && child !== undefined && child !== false;
  /*
   * The outer columns do not listen to the anchor at all; only the middle one does. That is a role on
   * one axis rather than a second ladder of the nine placements.
   *
   * No middle is invented: the kind declares one (`PHI_CENTRED_SLOT_DEFAULT_ANCHOR`), which is what
   * this client used to reach by falling through its own ladder.
   */
  const placement = resolvePhiPlacement(
    anchor,
    slotRole === "left" ? "pinInlineStart" : slotRole === "right" ? "pinInlineEnd" : undefined,
  );
  const horizontal = phiFlexPlacementWord(placement.inline);
  const vertical = phiFlexPlacementWord(placement.block);
  /*
   * The same placement again, as the margins a child that fills is moved by.
   *
   * `justify-content` only reaches a child that leaves room in the column. A child that fills -- or
   * caps itself and fills up to the cap -- is placed by the auto margins it reads off
   * `--phi-slot-inline-margin-*` instead, and those inherit: a column stated none, so its children took
   * whatever a Flex Vertical further up had handed down, and an auto margin beats the column's
   * `justify-content`. A left slot inside a centred column therefore centred.
   *
   * Every column states both, `0` included, which is what stops the inheritance rather than merely
   * correcting it here.
   */
  const placementMargins = resolvePhiSlotPlacementMargins({ inline: placement.inline, block: null });

  return (
    <div
      key={key}
      className={phiLayoutSlotClassName(isAuthoringRender)}
      data-phi-layout-has-content={phiLayoutSlotContentMarker(isAuthoringRender, hasContent)}
      data-phi-layout-slot-role={slotRole}
      // What a row that wraps on a phone drops (`styles/layout.css`): a column with nothing in it takes no line.
      data-phi-layout-slot-empty={hasContent ? undefined : "true"}
      style={{
        position: "relative",
        minWidth: 0,
        minHeight: 0,
        alignSelf: "stretch",
        display: "flex",
        flexDirection: "column",
        alignItems: "stretch",
        justifyContent: "flex-start",
        flex: resolvedWidth ? `0 0 ${resolvedWidth}` : flex,
        width: resolvedWidth,
        maxWidth: resolvedWidth,
        boxSizing: "border-box",
        ...placementMargins,
      } as CSSProperties}
    >
      {hasContent ? (
        <div
          style={{
            display: "flex",
            flex: "1 1 auto",
            width: "100%",
            height: "100%",
            minWidth: 0,
            minHeight: 0,
            justifyContent: horizontal,
            alignItems: vertical,
          }}
        >
          {child}
        </div>
      ) : null}
      {!hasContent && showInsertButton && typeof editSlotAction === "function" && typeof slotIndex === "number" && editRenderInsertControl
        ? editRenderInsertControl({
          presentation: "overlay",
          slotIndex,
          label,
          anchor,
          slotRole,
          onInsert: (targetSlotIndex) =>
            editSlotAction(targetSlotIndex, {
              defaultPickSection: "widget",
              allowWidgetSection: true,
              slotIndex: targetSlotIndex,
            }),
        })
        : null}
      {!hasContent && typeof editSlotAction !== "function" ? (
        <div
          style={{
            flex: "1 1 auto",
            minWidth: 0,
            minHeight: 0,
            width: "100%",
          }}
        />
      ) : null}
    </div>
  );
}

/** How much faster the middle slot grows than a side that does not grow at all: it takes the rest. */
const PHI_THREE_COLUMN_UNBALANCED_MIDDLE_GROW = 2;

/**
 * The `flex` of each column.
 *
 * A balanced side grows by its share and the middle by what two sides leave of a hundred, so 25 is
 * 25 : 50 : 25 -- the 1 : 2 : 1 the Layout always had -- and 33 is 33 : 34 : 33. Growth, not a percent
 * width: the gaps come out of the row first and the rest is shared, where three percent widths and two
 * gaps would be wider than the row.
 *
 * On a phone (`styles/layout.css`) the variables give way to sides as wide as their content and a middle
 * taking the rest, whatever the share. A fixed width wins over both, on every screen.
 */
export function resolvePhiThreeColumnFlex({
  balancedSides = true,
  sideShare = PHI_CMS_THREE_COLUMN_DEFAULT_SIDE_SHARE,
  leftWidth,
  middleWidth,
  rightWidth,
}: Pick<PhiThreeColumnLayoutProps, "balancedSides" | "sideShare" | "leftWidth" | "middleWidth" | "rightWidth">) {
  const resolvedLeftWidth = normalizePhiCssSize(leftWidth);
  const resolvedMiddleWidth = normalizePhiCssSize(middleWidth);
  const resolvedRightWidth = normalizePhiCssSize(rightWidth);
  /*
   * Balanced sides are a wide screen's: on a phone (`styles/layout.css`) the variables below make every
   * side as wide as its content and nothing when empty, and the middle takes the rest. A centred middle
   * was worth two equal sides of a 390px row; a link of 83px in a side of 81 was not.
   */
  const sideFlex = balancedSides ? `var(--phi-three-column-side-flex, ${sideShare} 1 0)` : "0 1 auto";
  /*
   * The middle is the main thing: with balanced sides it grows by the rest of the hundred, so the sides
   * stay equal to each other and the middle stays centred; without, it takes what the sides' content
   * leaves.
   */
  const middleGrow = balancedSides ? 100 - 2 * sideShare : PHI_THREE_COLUMN_UNBALANCED_MIDDLE_GROW;
  return {
    left: resolvedLeftWidth ? `0 0 ${resolvedLeftWidth}` : sideFlex,
    middle: resolvedMiddleWidth ? `0 0 ${resolvedMiddleWidth}` : `var(--phi-three-column-middle-flex, ${middleGrow} 1 0)`,
    right: resolvedRightWidth ? `0 0 ${resolvedRightWidth}` : sideFlex,
  };
}

export function PhiThreeColumnLayout({
  blockId,
  slots,
  balancedSides = true,
  sideShare = PHI_CMS_THREE_COLUMN_DEFAULT_SIDE_SHARE,
  gap = PHI_THREE_COLUMN_LAYOUT_DEFAULTS.gap as number | string,
  wrap = PHI_THREE_COLUMN_LAYOUT_DEFAULTS.wrap as boolean | CSSProperties["flexWrap"] | undefined,
  align,
  justify,
  leftWidth,
  middleWidth,
  rightWidth,
  editSlotAnchor = "center",
  editSlotAction,
  editRenderInsertControl,
  renderMode = "live",
  ...layoutProps
}: PhiThreeColumnLayoutProps) {
  const isAuthoringRender = isPhiLayoutAuthoringRender({ editSlotAction, renderMode });
  const {
    style,
    layoutKind = "threecol",
    padding,
    paddingTop,
    paddingRight,
    paddingBottom,
    paddingLeft,
    surface,
    labelEnd,
    size,
    minSize,
    maxSize,
    collapsedSizeHint,
  } = layoutProps;
  const resolvedRenderMode = renderMode ?? "live";
  const {
    left: leftFlex,
    middle: middleFlex,
    right: rightFlex,
  } = resolvePhiThreeColumnFlex({ balancedSides, sideShare, leftWidth, middleWidth, rightWidth });
  const showInsertButton = resolvedRenderMode === "editor";
  const layoutBox = resolvePhiLayoutBox({ size, minSize, maxSize, collapsedSizeHint });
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
  return (
    <PhiLayoutSurfaceBox
      blockId={blockId}
      surface={surface}
      ground={ground}
      data-layout-kind={layoutKind}
      // A row that may wrap is the one a phone breaks into lines (`styles/layout.css`); `wrap: false` stays one row.
      data-phi-three-column-wrap={wrap === true || wrap === "wrap" || wrap === "wrap-reverse" ? "true" : undefined}
      data-phi-block-id={blockId ?? undefined}
      className="phi-layout"
      data-phi-block-render-mode={resolvedRenderMode}
      data-phi-debug-scaffold={undefined}
      data-phi-layout-debug-layer={phiLayoutDebugLayerMarker(isAuthoringRender)}
      data-phi-layout-has-explicit-layout-background={hasExplicitLayoutBackground ? "true" : "false"}
      {...layoutBox.attributes}
      /*
       * The room a profiled child is offered is the row: a column on a phone is as wide as its content,
       * and a box whose width comes from its content cannot be a size container.
       */
      {...phiSlotContainerAttributes(
        slots.slice(0, 3).some((slot) => resolvePhiLayoutSlotChildSizing(slot).queriesRoom),
      )}
      style={omitPhiBlockProfiledDeclarations({
        position: "relative",
        minWidth: 0,
        minHeight: 0,
        /*
         * Its own geometry, the way every other Layout states it.
         *
         * The four fields were declared in this client's props and passed by its plugin, and then
         * dropped -- not destructured, not read. A three-column Layout with an authored width was
         * therefore whatever its slot gave it, and only the frame above it held a maximum. This is the
         * same call `PhiBaseLayout` makes; this client draws its row itself instead of going through
         * it, which is how it came to miss the one thing the base box does first.
         */
        ...layoutBox.style,
        ...resolvedLayoutStyle,
        display: "flex",
        flexDirection: "row",
        flexWrap: wrap === true ? "wrap" : wrap === false ? "nowrap" : wrap,
      alignItems: align ?? "stretch",
      justifyContent: justify,
      gap: normalizePhiCssSize(gap) ?? (resolvePhiLayoutDefaults("threecol").gap as number | string),
      ...style,
      }, layoutBox.declarations)}
    >
      {renderColumn(
        isAuthoringRender,
        "slot-1",
        slots[0] ?? null,
        leftWidth,
        leftFlex,
        editSlotAnchor,
        "left",
        editSlotAction,
        editRenderInsertControl,
        0,
        PHI_CMS_THREE_COLUMN_LAYOUT_SLOTS[0]?.label,
        showInsertButton,
      )}
      {renderColumn(
        isAuthoringRender,
        "slot-2",
        slots[1] ?? null,
        middleWidth,
        middleFlex,
        editSlotAnchor,
        "middle",
        editSlotAction,
        editRenderInsertControl,
        1,
        PHI_CMS_THREE_COLUMN_LAYOUT_SLOTS[1]?.label,
        showInsertButton,
      )}
      {renderColumn(
        isAuthoringRender,
        "slot-3",
        slots[2] ?? null,
        rightWidth,
        rightFlex,
        editSlotAnchor,
        "right",
        editSlotAction,
        editRenderInsertControl,
        2,
        PHI_CMS_THREE_COLUMN_LAYOUT_SLOTS[2]?.label,
        showInsertButton,
      )}
    </PhiLayoutSurfaceBox>
  );
}
