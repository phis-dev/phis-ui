// Why this file exists: the rule `validate-dialog-builder` enforces is read here, apart from the walk, so a
// test can hand it source text and see what it refuses.
import { lineOf, stripComments } from "./text.mjs";

/**
 * Every dialog is built with `nodes.dialog` (OVERLAYS.md, "Page preset Overlays"; AGENTS.md, "Before you
 * copy a builder").
 *
 * A dialog assembled by hand -- an Overlay of type `modal`, its body Layout with the dialog's ground spread
 * into it, a footer with the dialog's Command Toolbar config -- looked like one built by `dialog` on the
 * day it was written and drifted from it every day after: the house width, the body's inset, the footer's
 * label. phis-ui's last ones were moved onto the builder on 2026-12-06, long after an audit had named them,
 * and a Module had meanwhile copied the Settings shell's hand-built one node for node, because that was the
 * example in front of it.
 *
 * So the three dialog constants are spelled only where the dialog is defined, built and checked, and a
 * modal is declared nowhere else. A Drawer is not a dialog and is not looked at.
 */

/** Where the dialog is defined (`cms-dialog`), built (`cms-preset-nodes`) and checked (`preset-tree-contract-check`). */
export const DIALOG_HELPER_FILES = new Set([
  "helpers/cms-dialog.ts",
  "helpers/cms-preset-nodes.ts",
  "helpers/preset-tree-contract-check.ts",
]);

const DIALOG_CONSTANTS = /\bPHI_DIALOG_(?:BODY_CONFIG|BLEED_BODY_CONFIG|COMMANDS_CONFIG)\b/gu;
const MODAL_OVERLAY = /\boverlayType\s*:\s*(["'])modal\1/gu;

/**
 * What a source file does that only `nodes.dialog` may, as messages that name the line.
 *
 * Comments are blanked first -- a sentence that names a constant is not a finding -- and kept as blank
 * lines, so the line is the line in the file. A dialog helper file is never a finding.
 *
 * @param {string} file the path relative to the repository root, "/" separated
 * @param {string} raw the file's text
 * @returns {string[]}
 */
export function findDialogBuilderViolations(file, raw) {
  if (DIALOG_HELPER_FILES.has(file)) return [];
  const code = stripComments(raw.replace(/\/\*[\s\S]*?\*\//gu, (comment) => comment.replace(/[^\n]/gu, " ")));
  const failures = [];
  for (const match of code.matchAll(MODAL_OVERLAY)) {
    failures.push(
      `${file}:${lineOf(code, match.index)} declares a modal Overlay by hand. Build the dialog with \`nodes.dialog\` `
        + "from `createPhiCmsPresetNodes` (THIRD_PARTY_MODULES.md, \"Dialogs\"): it returns the Overlay, its body "
        + "and footer Layouts and the footer's Command Toolbar.",
    );
  }
  for (const match of code.matchAll(DIALOG_CONSTANTS)) {
    failures.push(
      `${file}:${lineOf(code, match.index)} spells \`${match[0]}\`, which only the dialog builder applies. Hand the `
        + "dialog to `nodes.dialog`: `body.typeKey`, `body.variant` and `body.config` say what differs about a "
        + "body, `commands.config` what the buttons are.",
    );
  }
  return failures;
}
