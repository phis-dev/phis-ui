import process from "node:process";

import { DIALOG_HELPER_FILES, findDialogBuilderViolations } from "./lib/dialog-builder-check.mjs";
import { repositoryRoot } from "./lib/repo-root.mjs";
import { listSourceFiles } from "./lib/source-files.mjs";
import { readSource } from "./lib/text.mjs";

/**
 * Every dialog is built with `nodes.dialog`: no modal Overlay is declared by hand, and the dialog's body
 * and actions constants are spelled only where the dialog is defined, built and checked
 * (`lib/dialog-builder-check.mjs`).
 *
 * Every source file is read, not only the preset trees: an Overlay preset can live beside its Module
 * (`avatar/overlay-tree.server.ts`), and a helper that builds dialogs for others can live anywhere. Tests
 * are not read -- they build deviating dialogs on purpose, to prove that `checkPhiPresetTreeContract`
 * refuses them.
 */

const files = await listSourceFiles(".", {
  skipDirectories: ["node_modules", "dist", ".next", ".git", "scripts"],
  includeTests: false,
  relativeTo: repositoryRoot,
  sort: true,
});

const failures = [];
for (const file of files) {
  failures.push(...findDialogBuilderViolations(file, await readSource(file)));
}

if (failures.length > 0) {
  console.error(`Dialog builder validation failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}

console.log(
  `Dialogs built with nodes.dialog (${files.length - DIALOG_HELPER_FILES.size} source files read, `
    + `${DIALOG_HELPER_FILES.size} dialog helpers exempt).`,
);
