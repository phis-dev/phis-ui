"use client";

import type { ReactNode } from "react";

import { PHI_DIALOG_BODY } from "../../helpers/dialog-chrome";
import { PHI_LAYOUT_GAP } from "../../theme/antd-css-var-contract";
import type { PhiCmsMountPolicy } from "../../types/cms-mount-policy";
import type { PhiOverlayCloseSource, PhiOverlayMaskBehaviour } from "../../types/cms-overlay";
import type { PhiControlSize } from "../../types/control";
import { PhiAlertControl, type PhiAlertControlProps } from "./phi-alert-control";
import { PhiDialogActionsControl, type PhiDialogAction } from "./phi-dialog-actions-control";
import { PhiFlexControl } from "./phi-flex-control";
import { PhiModalControl, type PhiModalControlProps } from "./phi-modal-control";
import { PhiDrawerControl, type PhiDrawerControlProps } from "./phi-drawer-control";

/**
 * A Dialog built in code: a title, one subject, an optional notice above it, and the actions below.
 *
 * **This is the code-side counterpart to an Overlay's Body and Footer Layouts, and the reason it exists
 * is that they were missing.** `PhiModalControl` and `PhiDrawerControl` zero container, header, body and
 * footer by contract, because the Overlay container path (`components/overlays/`) fills those zones with
 * Layout nodes that carry their own padding. A tree Overlay therefore needs the shell to bring none. A
 * Dialog assembled in a component has no Layout nodes -- so every caller that reached for the shell
 * directly had to reinvent the inside, and the three that did disagreed: one set `padding: base`, one
 * set nothing and let its table touch the modal edge, and their action rows used two different gaps.
 *
 * So the rule is: **code reaches for this, the tree reaches for `PhiOverlayContainerClient`, and nobody
 * reaches for `PhiModalControl` directly.** A Dialog whose inside is a tree of Widgets is an Overlay and
 * belongs in a preset ([OVERLAYS.md](../../OVERLAYS.md)); a Dialog whose inside is one component belongs
 * here.
 *
 * The shape it renders is the one `dialog` on `createPhiCmsPresetNodes` builds for a tree Overlay, so the
 * two paths land on the same thing rather than on something similar: the Body stands on the Theme's wash,
 * one `base` in from every edge, its children the Theme's Layout gap apart, the notice first and the
 * subject under it; the Footer is `PhiDialogActionsControl` -- the Command Toolbar's Control, one compact
 * group of labelled medium buttons, anchored right, `xs` from the fold and from the right edge and `base`
 * from the left. Both paths read those values from one place (`helpers/dialog-chrome.ts`) rather than from
 * each other -- the Layout presets are creation defaults a Builder may edit afterwards, which is not a
 * constant to depend on.
 *
 * A Modal unless `presentation` says `drawer`: the Header Navigation's entries on a phone were the first
 * Dialog built in code and drawn from the side. `PhiDrawerControl` zeroes its zones as the Modal does, so
 * the inside is the same; `placement` is the Drawer's own, and `size` sizes whichever of the two it is.
 */

/**
 * A button of the Footer (`PhiDialogAction`). `action` names the part it plays -- `cancel`, `save` or
 * `apply` -- and gives it that part's icon and look, as a Command Toolbar button with the same `action`
 * has them in a tree dialog; a stated `icon` or `type` wins.
 */
export type PhiDialogControlAction = PhiDialogAction;

/*
 * The body's ground: the wash's colour, which is all a wash draws -- no line, no depth, and no corner, since
 * the Modal or Drawer has the one there is (`styles/layout.css`). Read off the Surface rather than drawn by
 * the Surface resolver, which would bring every Background a Surface can have into each page with a
 * Dialog; the test holds it to what the resolver draws for the tree's body.
 */
const PHI_DIALOG_BODY_GROUND = PHI_DIALOG_BODY.surface.background.base.color;

export type PhiDialogControlProps = {
  open: boolean;
  title?: ReactNode;
  /** The Dialog's subject: the one thing it is about. */
  children: ReactNode;
  /**
   * A notice above the subject -- a validation failure, a warning about what the action does.
   *
   * The Alert's own props rather than a second vocabulary for them, because the placement is the only
   * decision this Control is making: it belongs above the subject and inside the Body's padding, which
   * is exactly where a caller composing it by hand tended not to put it.
   */
  alert?: PhiAlertControlProps | null;
  /**
   * The Footer's buttons, in reading order, cancel-first.
   *
   * An empty list renders no Footer at all rather than an empty bar, because a Dialog that only informs
   * is dismissed by its close button and a strip of padding under the text is not an affordance.
   */
  actions?: readonly PhiDialogControlAction[];
  controlSize?: PhiControlSize;
  centered?: boolean;
  closable?: boolean;
  keyboard?: boolean;
  mask?: PhiOverlayMaskBehaviour;
  mountPolicy?: PhiCmsMountPolicy;
  /** A styling hook for a surface that mounts the Dialog inside its own popup container. */
  rootClassName?: string;
  /** A Modal (the default) or a Drawer from the side. */
  presentation?: "modal" | "drawer";
  /** The edge a Drawer comes from. */
  placement?: PhiDrawerControlProps["placement"];
  /**
   * The Dialog's size, a block's pair: a Modal's `width` (over `controlSize`), a Drawer's `width`, or its
   * `height` from the top or bottom. A Dialog whose subject is a Form takes the Form's width
   * (`resolvePhiDialogFormGeometry`).
   */
  size?: PhiDrawerControlProps["size"];
  /** A Modal's viewport limit, as `maxSize` of an Overlay (`{ width: "90vw" }`). */
  maxSize?: PhiModalControlProps["maxSize"];
  onDismiss?: (source: PhiOverlayCloseSource) => void;
  afterOpenChange?: (open: boolean) => void;
};

export function PhiDialogControl({
  open,
  title,
  children,
  alert,
  actions,
  controlSize = "medium",
  centered,
  closable,
  keyboard,
  mask,
  mountPolicy,
  rootClassName,
  presentation = "modal",
  placement,
  size,
  maxSize,
  onDismiss,
  afterOpenChange,
}: PhiDialogControlProps) {
  const body = (
    <PhiFlexControl
      vertical
      gap={PHI_LAYOUT_GAP}
      style={{
        backgroundColor: PHI_DIALOG_BODY_GROUND,
        padding: PHI_DIALOG_BODY.padding,
        width: "100%",
        minWidth: 0,
        // A Drawer's body is a column the full height of the panel; the ground reaches its foot.
        flex: "1 0 auto",
      }}
    >
      {alert == null ? null : <PhiAlertControl {...alert} />}
      {children}
    </PhiFlexControl>
  );
  /*
   * An empty list renders no Footer at all (`actions`), and `PhiDialogActionsControl` draws nothing for one;
   * the shell is told so, rather than handed an element that renders nothing.
   */
  const footer = actions == null || actions.length === 0 ? null : <PhiDialogActionsControl actions={actions} />;

  if (presentation === "drawer") {
    return (
      <PhiDrawerControl
        open={open}
        title={title}
        closable={closable}
        keyboard={keyboard}
        mask={mask}
        mountPolicy={mountPolicy}
        placement={placement}
        size={size}
        onDismiss={onDismiss}
        afterOpenChange={afterOpenChange}
        body={body}
        footer={footer}
      />
    );
  }

  return (
    <PhiModalControl
      open={open}
      title={title}
      closable={closable}
      keyboard={keyboard}
      mask={mask}
      mountPolicy={mountPolicy}
      centered={centered}
      controlSize={controlSize}
      size={size}
      maxSize={maxSize}
      rootClassName={rootClassName}
      onDismiss={onDismiss}
      afterOpenChange={afterOpenChange}
      body={body}
      footer={footer}
    />
  );
}
