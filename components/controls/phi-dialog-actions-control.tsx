"use client";

import type { ReactNode } from "react";

import {
  PHI_DIALOG_ACTIONS_GAP,
  PHI_DIALOG_ACTIONS_PADDING,
  PHI_DIALOG_ACTIONS_TOOLBAR,
} from "../../helpers/dialog-chrome";
import { resolvePhiButtonVariantPresentation } from "../widgets/config/button-variant";
import {
  PHI_COMMON_CONTROL_DEFAULT_LABELS,
  type PhiCommonControlActionKey,
} from "../widgets/label-types/common-controls";
import { PhiIcon } from "../shell/phi-icon";
import type { PhiButtonType } from "./phi-button-types";
import { PhiFlexControl } from "./phi-flex-control";
import { PhiToolbarControl, type PhiToolbarControlItem } from "./phi-toolbar-control";

/**
 * The part a button plays in a dialog's decision, from the common actions a Command Toolbar names
 * (`PHI_COMMON_CONTROL_DEFAULT_LABELS`): Cancel, Save, Apply.
 */
export type PhiDialogActionRole = Extract<PhiCommonControlActionKey, "cancel" | "save" | "apply">;

export type PhiDialogAction = {
  key: string;
  /** The button's words, already translated: the role does not choose them, as it does in a tree. */
  label: ReactNode;
  /**
   * The part it plays: its icon and its look, as a Command Toolbar button with that `action` has them --
   * Cancel the close icon, Save the save icon, Apply the check icon and the primary look. `icon` and
   * `type` stated beside it win; a button that is none of the three states neither and keeps its own.
   */
  action?: PhiDialogActionRole;
  type?: PhiButtonType;
  danger?: boolean;
  disabled?: boolean;
  loading?: boolean;
  icon?: Exclude<ReactNode, string>;
  onClick: () => void;
};

export type PhiDialogActionsControlProps = {
  /** The buttons, in reading order, cancel-first. An empty list draws nothing. */
  actions: readonly PhiDialogAction[];
};

/**
 * One dialog button as a toolbar item, resolved the way the Command Toolbar resolves a button
 * (`usePhiCommandButtons`): the role's icon at the toolbar's size, its look by the role's variant, a plain
 * button where neither says otherwise, and the label as its accessible name.
 */
export function resolvePhiDialogActionItem(action: PhiDialogAction): PhiToolbarControlItem {
  const role = action.action ? PHI_COMMON_CONTROL_DEFAULT_LABELS.actions[action.action] : null;
  return {
    key: action.key,
    ariaLabel: typeof action.label === "string" && action.label ? action.label : undefined,
    label: action.label,
    type: action.type ?? resolvePhiButtonVariantPresentation(role?.variant).type ?? "default",
    danger: action.danger ?? role?.danger === true,
    disabled: action.disabled === true,
    loading: action.loading,
    // As a Command Toolbar draws an icon it names (`resolvePhiButtonIcon`), at the button's own size.
    icon: action.icon ?? (role ? <PhiIcon name={role.icon} size="1em" /> : null),
  };
}

/**
 * A dialog's footer drawn in code: its actions as the footer of a dialog in a tree draws them, at the
 * right and in the middle of the row.
 *
 * The same Control the Command Toolbar Widget renders (`PhiToolbarControl`), with the toolbar settings a
 * dialog's footer gives it (`PHI_DIALOG_COMMANDS_CONFIG`), in a row with the `overlay-actions` footer's
 * inset -- both read `helpers/dialog-chrome.ts`. `PhiDialogControl` draws its footer with it; a surface
 * that draws a dialog's zones itself uses it for the row of buttons, so it does not compose a second one.
 */
export function PhiDialogActionsControl({ actions }: PhiDialogActionsControlProps) {
  if (actions.length === 0) return null;
  const byKey = new Map(actions.map((action) => [action.key, action]));
  return (
    <PhiFlexControl
      align="center"
      justify="end"
      gap={PHI_DIALOG_ACTIONS_GAP}
      wrap="wrap"
      style={{ ...PHI_DIALOG_ACTIONS_PADDING, width: "100%", minWidth: 0 }}
    >
      <PhiToolbarControl
        items={actions.map(resolvePhiDialogActionItem)}
        compact={PHI_DIALOG_ACTIONS_TOOLBAR.compact}
        showLabels={PHI_DIALOG_ACTIONS_TOOLBAR.showLabels}
        size={PHI_DIALOG_ACTIONS_TOOLBAR.controlSize}
        onActivate={(key) => byKey.get(key)?.onClick()}
      />
    </PhiFlexControl>
  );
}
