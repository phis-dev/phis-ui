import { describe, expect, it } from "vitest";

import { DIALOG_HELPER_FILES, findDialogBuilderViolations } from "./dialog-builder-check.mjs";

const FILE = "plugins/runtime-modules/example/trees/page.ts";

describe("the dialog builder check", () => {
  it("refuses a modal Overlay declared by hand, on its line", () => {
    const source = [
      "const overlay = nodes.overlay({",
      "  id: ids.overlay,",
      "  overlayType: \"modal\",",
      "  bodyLayoutNodeId: ids.body,",
      "});",
    ].join("\n");
    const [finding, ...rest] = findDialogBuilderViolations(FILE, source);
    expect(rest).toEqual([]);
    expect(finding).toMatch(new RegExp(`^${FILE}:3 declares a modal Overlay by hand`, "u"));
  });

  it("refuses every spelling of the dialog's body and actions constants", () => {
    const source = [
      "config: { ...PHI_DIALOG_BODY_CONFIG },",
      "config: { ...PHI_DIALOG_BLEED_BODY_CONFIG },",
      "config: { key: \"commands\", ...PHI_DIALOG_COMMANDS_CONFIG },",
      "surface: PHI_DIALOG_BODY_CONFIG.surface,",
    ].join("\n");
    expect(findDialogBuilderViolations(FILE, source).map((finding) => finding.split(" ")[0]))
      .toEqual([`${FILE}:1`, `${FILE}:2`, `${FILE}:3`, `${FILE}:4`]);
  });

  it("leaves a Drawer, a dialog built by `nodes.dialog` and the dialog's other constants alone", () => {
    const source = [
      "nodes.overlay({ id, overlayType: \"drawer\", bodyLayoutNodeId });",
      "nodes.dialog({ id, bodyLayoutNodeId, body: { typeKey: \"content\", variant: \"bleed\" }, config: { size: { width: PHI_DIALOG_WIDTH_SINGLE_COLUMN } } });",
    ].join("\n");
    expect(findDialogBuilderViolations(FILE, source)).toEqual([]);
  });

  it("reads no comment, and counts lines past one", () => {
    const source = [
      "/*",
      " * Not `overlayType: \"modal\"` and not PHI_DIALOG_BODY_CONFIG: a sentence about them.",
      " */",
      "// PHI_DIALOG_COMMANDS_CONFIG, in a line comment",
      "const overlayType: \"modal\" = value;",
    ].join("\n");
    expect(findDialogBuilderViolations(FILE, source)).toEqual([
      expect.stringMatching(new RegExp(`^${FILE}:5 `, "u")),
    ]);
  });

  it("exempts the files that define, build and check the dialog", () => {
    expect([...DIALOG_HELPER_FILES]).toEqual([
      "helpers/cms-dialog.ts",
      "helpers/cms-preset-nodes.ts",
      "helpers/preset-tree-contract-check.ts",
    ]);
    for (const file of DIALOG_HELPER_FILES) {
      expect(findDialogBuilderViolations(file, "overlayType: \"modal\", ...PHI_DIALOG_BODY_CONFIG")).toEqual([]);
    }
  });
});
