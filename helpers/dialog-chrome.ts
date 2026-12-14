import { PHI_SPACE } from "../theme/antd-css-var-contract";
import { PHI_SURFACE_WASH } from "./surface-presets";

/*
 * What a dialog looks like, as the values both of its paths read.
 *
 * A dialog is built two ways: as an Overlay in a tree (`dialog` on `createPhiCmsPresetNodes`, the
 * `overlay-actions` footer preset, the Command Toolbar in it) and in code (`PhiDialogControl` with
 * `PhiDialogActionsControl`). They are meant to be one look, and they drifted while each stated its own
 * numbers: the code footer stood `base` off the right edge where the tree's stood `xs`, its buttons had no
 * icons and no size, and its body had no ground. So the numbers are here, once, and each path builds its
 * own shape from them -- the tree its node configs (`helpers/cms-dialog.ts`, `helpers/cms-layout-defaults.ts`),
 * the code its Controls.
 *
 * A leaf on purpose: the Controls read it, and `cms-dialog` would bring the Form geometry along.
 */

/** The body's ground and inset: the Theme's wash, the base step in from every edge. */
export const PHI_DIALOG_BODY = {
  padding: PHI_SPACE.base,
  surface: PHI_SURFACE_WASH,
} as const;

/** The footer's Command Toolbar: one compact group, labelled, at the medium size. */
export const PHI_DIALOG_ACTIONS_TOOLBAR = {
  compact: true,
  showLabels: true,
  controlSize: "medium",
} as const;

/**
 * The footer's inset: the `xs` step above, below and on the right, where the row of buttons ends near the
 * dialog's edge, and the `base` step on the left (owner, 2026-11-25; OVERLAYS.md, "Padding ownership").
 */
export const PHI_DIALOG_ACTIONS_PADDING = {
  paddingTop: PHI_SPACE.xs,
  paddingRight: PHI_SPACE.xs,
  paddingBottom: PHI_SPACE.xs,
  paddingLeft: PHI_SPACE.base,
} as const;

/** The gap between the footer's own children, where it has more than the one toolbar. */
export const PHI_DIALOG_ACTIONS_GAP = PHI_SPACE.xs;
