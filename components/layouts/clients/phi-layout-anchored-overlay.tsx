import { Children, isValidElement, type CSSProperties, type ReactNode } from "react";

import { buildPhiSlotChildDataAttributes, capPhiSlotMinimum, resolvePhiSlotChildSizing } from "../../../plugins/runtime/slot-size-policy";
import type { PhiAnchorWidgetPlacement } from "../../controls/phi-anchor-control-contract";
import {
  phiFlexPlacementWord,
  resolvePhiPlacement,
  resolvePhiSlotPlacementMargins,
} from "../phi-layout-contract";
import { phiSlotContainerAttributes } from "../../../helpers/block-geometry-profiles";

export type PhiLayoutAnchorRole = "left" | "middle" | "right";

export type PhiLayoutSlotChildSizing = {
  fillSlot: boolean;
  /** What the policy says, which is not the same as what the child ends up doing. */
  fillInline: boolean;
  fillBlock: boolean;
  hasExplicitWidth: boolean;
  hasExplicitHeight: boolean;
  /**
   * Whether the slot should stretch to the axis.
   *
   * The policy is already the effective one (`resolvePhiEffectiveSlotSizePolicy`), so a child that
   * states a size of its own reads as `fixed` here and not as `fill`. These two are the question a
   * Layout actually asks, named for what it wants to know rather than for what the policy is called.
   */
  stretchesInline: boolean;
  stretchesBlock: boolean;
  /** The child states `rest`; a Flex Layout also asks whether it still fills its main axis. */
  takesRest: boolean;
  minInlineSize: CSSProperties["minWidth"];
  minBlockSize: CSSProperties["minHeight"];
  maxInlineSize: CSSProperties["maxWidth"];
  maxBlockSize: CSSProperties["maxHeight"];
  /** The child names a value per profile; the box that offers it room declares the `phi-slot` container. */
  queriesRoom: boolean;
};

function isPhiLayoutNodeChild(child: ReactNode) {
  return isValidElement(child) && (child.props as { "data-layout-kind"?: unknown })["data-layout-kind"] != null;
}

export function resolvePhiLayoutSlotChildSizing(
  child: ReactNode,
): PhiLayoutSlotChildSizing {
  const childNodes = Children.toArray(child);
  // One child per slot is the contract; sizing a slot by its first of several would hide the break.
  if (childNodes.length > 1) {
    throw new Error(
      `Invalid Phi layout slot: expected exactly one child per slot, received ${childNodes.length}.`,
    );
  }

  const resolvedChild = childNodes.length > 0 ? childNodes[0] : child;
  const slotSizing = resolvePhiSlotChildSizing(
    resolvedChild,
    isPhiLayoutNodeChild(resolvedChild) ? "layout" : "widget",
  );

  return {
    fillSlot: slotSizing.policy.inline === "fill" || slotSizing.policy.block === "fill",
    fillInline: slotSizing.policy.inline === "fill",
    fillBlock: slotSizing.policy.block === "fill",
    hasExplicitWidth: slotSizing.explicitInlineSize,
    hasExplicitHeight: slotSizing.explicitBlockSize,
    stretchesInline: slotSizing.policy.inline === "fill",
    stretchesBlock: slotSizing.policy.block === "fill",
    takesRest: slotSizing.policy.takesRest === true,
    minInlineSize: capPhiSlotMinimum(slotSizing.minInlineSize),
    minBlockSize: slotSizing.minBlockSize,
    maxInlineSize: slotSizing.maxInlineSize,
    maxBlockSize: slotSizing.maxBlockSize,
    queriesRoom: slotSizing.queriesRoom,
  };
}

export type PhiLayoutAnchoredOverlayProps = {
  anchor?: PhiAnchorWidgetPlacement | null;
  slotRole?: PhiLayoutAnchorRole;
  positionMode?: "absolute" | "flow";
  fillAvailableInline?: boolean;
  fillAvailableBlock?: boolean;
  inset?: {
    top?: CSSProperties["top"];
    right?: CSSProperties["right"];
    bottom?: CSSProperties["bottom"];
    left?: CSSProperties["left"];
  };
  backgroundColor?: CSSProperties["backgroundColor"];
  children: ReactNode;
};

/**
 * The anchor's placement, as the margins a child that fills up to a cap is moved by. `justify-content`
 * reaches a child that leaves room in the row; a child stretched to the row and capped is placed by the
 * auto margins it reads off `--phi-slot-inline-margin-*`, and those inherit -- so an overlay that stated
 * none handed its child whatever Layout stood above. Stated on every overlay, `0` included.
 */
export function PhiLayoutAnchoredOverlay({
  anchor,
  slotRole,
  positionMode = "absolute",
  fillAvailableInline = false,
  fillAvailableBlock = false,
  inset,
  backgroundColor,
  children,
}: PhiLayoutAnchoredOverlayProps) {
  /*
   * An overlay in the right-hand role reads the anchor mirrored -- its "left" is the row's right --
   * which is a role on one axis rather than a second reading of the nine placements.
   *
   * No middle is invented here any more. This component used to answer an absent anchor with `center`,
   * which made it the place where four Layout kinds got their default without declaring one. They
   * declare it now (`PHI_CENTRED_SLOT_DEFAULT_ANCHOR`), so an anchor that arrives absent here means the
   * kind holding this overlay states none -- and a kind that states none stretches and starts, which is
   * what leaving the two words unset says.
   */
  const placement = resolvePhiPlacement(anchor, slotRole === "right" ? "mirrorInline" : undefined);
  const horizontal = phiFlexPlacementWord(placement.inline);
  const vertical = phiFlexPlacementWord(placement.block);
  const slotSizing = resolvePhiLayoutSlotChildSizing(children);
  /*
   * Both axes. The content box below is a flex row, so an auto margin places its child on the block
   * axis as well as the inline one -- a child stretched to a definite height and capped below it is
   * moved by the block margins the way a capped width is moved by the inline ones.
   */
  const placementMargins = resolvePhiSlotPlacementMargins(placement);

  return (
    <div
      /*
       * The room this overlay offers, and so the `phi-slot` container where its child names a profile:
       * the overlay is as wide as the Layout gives it, never as wide as its content.
       */
      {...phiSlotContainerAttributes(slotSizing.queriesRoom)}
      className={[
        "phi-layout-scaffold-anchor",
        positionMode === "flow" ? "phi-layout-scaffold-anchor--flow" : null,
      ].filter(Boolean).join(" ")}
      style={{
        justifyContent: horizontal,
        alignItems: vertical,
        backgroundColor: backgroundColor ?? "transparent",
        ...placementMargins,
        ...(positionMode === "absolute"
          ? {
              top: inset?.top ?? 0,
              right: inset?.right ?? 0,
              bottom: inset?.bottom ?? 0,
              left: inset?.left ?? 0,
            }
          : null),
        ...(positionMode === "flow"
          ? {
              width: slotSizing.fillInline || fillAvailableInline ? "100%" : undefined,
              height: slotSizing.fillBlock || fillAvailableBlock ? "100%" : undefined,
              minWidth: 0,
              minHeight: 0,
              flex: slotSizing.fillBlock || fillAvailableBlock ? "1 1 auto" : "0 0 auto",
              alignSelf: slotSizing.fillInline || fillAvailableInline ? "stretch" : undefined,
            }
          : null),
      } as CSSProperties}
    >
      <div
        className="phi-layout-scaffold-anchor__content"
        /* Not the raw policy: a wrapper at full width leaves the anchor above nothing to move. */
        style={{
          width: slotSizing.stretchesInline ? "100%" : undefined,
          height: slotSizing.stretchesBlock ? "100%" : undefined,
        }}
        {...buildPhiSlotChildDataAttributes(
          {
            inline: slotSizing.fillInline ? "fill" : "intrinsic",
            block: slotSizing.fillBlock ? "fill" : "intrinsic",
            ...(slotSizing.takesRest ? { takesRest: true as const } : {}),
          },
          {
            explicitInlineSize: slotSizing.hasExplicitWidth,
            explicitBlockSize: slotSizing.hasExplicitHeight,
          },
        )}
      >
        {children}
      </div>
    </div>
  );
}
