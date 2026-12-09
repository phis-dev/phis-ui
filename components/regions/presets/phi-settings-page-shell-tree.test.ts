import { describe, expect, it } from "vitest";

import { PhiCmsFlags, PhiCmsPageType, PhiCmsStatus } from "../../../constants/phi-cms";
import { PHI_DIALOG_COMMANDS_CONFIG, PHI_DIALOG_WIDTH_SINGLE_COLUMN } from "../../../helpers/cms-dialog";
import { checkPhiPresetTreeContract } from "../../../helpers/preset-tree-contract-check";
import { PHI_LAYOUT } from "../../../theme/phi-tokens";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../types/access";
import type { PhiCmsPageNode } from "../../../types/cms";
import type { PhiFormDescriptor } from "../../../types";
import { buildPhiSettingsPageShellTree, type PhiSettingsPageShellOverlay } from "./phi-settings-page-shell-tree";

const PAGE = {
  id: 11,
  siteId: 1,
  areaMask: 8,
  path: "/settings/example",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 8,
  accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null,
  descriptionMsgId: null,
  heroRootLayoutNodeId: null,
  headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null,
  footerTopRootLayoutNodeId: null,
  drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null,
  layoutConfig: {},
} satisfies PhiCmsPageNode;

const ONE_COLUMN = {
  schemaVersion: 1,
  key: "shell-test",
  fields: [{
    key: "name",
    fieldProviderKey: "@phis/ui/form-fields/text",
    label: { kind: "literal", value: "Name" },
  } as PhiFormDescriptor["fields"][number]],
} as PhiFormDescriptor;

const overlay = (nodeKey: string, extra: Partial<PhiSettingsPageShellOverlay>): PhiSettingsPageShellOverlay => ({
  nodeKey,
  title: `Title ${nodeKey}`,
  openActionKey: nodeKey,
  formId: `@phis/ui/modules/shell-test/forms/${nodeKey}`,
  label: `Form ${nodeKey}`,
  ...extra,
});

function build() {
  return buildPhiSettingsPageShellTree({
    page: PAGE,
    ownerModuleId: "@phis/ui/modules/shell-test",
    presetKey: "shell-test-page",
    regionId: -1,
    label: "Example",
    panels: [{ nodeKey: "panelMain", title: "Main", sections: [] }],
    overlays: [
      overlay("stated", { size: { width: 720 }, form: { descriptor: ONE_COLUMN } }),
      overlay("fromForm", { form: { descriptor: ONE_COLUMN } }),
      overlay("neither", {}),
    ],
  });
}

/* SETTINGS.md section 4: the panels run the Page's width; a Form keeps its own measure. */
describe("the Settings page shell's width", () => {
  it("states no maximum on the Collapsible, so a panel's Tables take the width of the Page", () => {
    const tree = buildPhiSettingsPageShellTree({
      page: PAGE,
      ownerModuleId: "@phis/ui/modules/shell-test",
      presetKey: "shell-test-page",
      regionId: -1,
      label: "Example",
      panels: [{
        nodeKey: "panelMain",
        title: "Main",
        sections: [
          { kind: "form", nodeKey: "mainForm", formId: "@phis/ui/modules/shell-test/forms/main", label: "Main" },
          { nodeKey: "mainTable", typeKey: "table", label: "Rows" },
        ],
      }],
    });
    const collapsible = tree.layoutNodes.find((node) => String(node.widgetType).endsWith("collapsible"))!;
    expect(collapsible.config).not.toHaveProperty("maxSize");
    const form = tree.contentWidgets.find((node) => node.label === "Main")!;
    expect(form.config.maxFormWidth).toBe(PHI_LAYOUT.readingMax);
    const table = tree.contentWidgets.find((node) => node.label === "Rows")!;
    expect(table.config).not.toHaveProperty("maxSize");
  });
});

/* The Settings shell's dialogs are `nodes.dialog`'s, under the ids and labels the shell always gave them. */
describe("the Settings page shell's dialogs", () => {
  it("are as wide as stated, else as their Form needs, else the Modal's own width", () => {
    const [stated, fromForm, neither] = build().overlays;
    expect(stated!.config.size).toEqual({ width: 720 });
    expect(fromForm!.config.size).toEqual({ width: PHI_DIALOG_WIDTH_SINGLE_COLUMN });
    expect(neither!.config).not.toHaveProperty("size");
    expect(neither!.config).not.toHaveProperty("maxSize");
  });

  it("label the Overlay, its body and its footer with the title, and keep the toolbar's words untranslated", () => {
    const tree = build();
    const dialog = tree.overlays[1]!;
    const layout = (id: string | null) => tree.layoutNodes.find((node) => node.id === id)!;
    expect(dialog.label).toBe("Title fromForm");
    expect(dialog.footerPresentation).toBe("actions");
    expect(layout(dialog.bodyLayoutNodeId).label).toBe("Title fromForm");
    expect(layout(dialog.footerLayoutNodeId).label).toBe("Title fromForm");
    const commands = tree.contentWidgets.find((node) => node.parentLayoutNodeId === dialog.footerLayoutNodeId)!;
    expect(commands.label).toBe("Title fromForm");
    expect(commands.flags & PhiCmsFlags.NoTranslate).toBe(PhiCmsFlags.NoTranslate);
    expect(commands.config).toMatchObject({ key: "fromForm-commands", ...PHI_DIALOG_COMMANDS_CONFIG });
    const form = tree.contentWidgets.find((node) => node.parentLayoutNodeId === dialog.bodyLayoutNodeId)!;
    expect(form.config.formId).toBe("@phis/ui/modules/shell-test/forms/fromForm");
  });

  it("hold to the preset tree contract the descriptor compiler throws on", () => {
    expect(checkPhiPresetTreeContract(build(), { page: PAGE })).toEqual([]);
  });
});
