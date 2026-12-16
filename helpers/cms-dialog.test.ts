import { parsePhiCmsOverlayConfig } from "../types/cms-overlay";
import { readPhiDialogHeaderTabsBinding } from "./read-dialog-header-tabs";
import { createPhiSignalAddress } from "../types/signals";
import { describe, expect, it } from "vitest";

import {
  PHI_FORM_DEFAULT_LAYOUT,
  PHI_FORM_SIDE_END_HALF,
  PHI_FORM_SIDE_START_HALF,
  PHI_FORM_STACKED_FULL,
  PHI_FORM_STACKED_LAYOUT,
  PHI_FORM_RESPONSIVE_MIN_WIDTH,
  resolvePhiFormColumnCount,
  resolvePhiFormColumnStep,
  resolvePhiFormGridPlacement,
  resolvePhiFormHouseMaxWidth,
  resolvePhiFormLayout,
} from "../components/forms/form-descriptor-contract";
import { PHI_CONTAINER_BREAKPOINT_REGION } from "../theme/phi-container-breakpoints";
import { PhiCmsPageType, PhiCmsStatus } from "../constants/phi-cms";
import { checkPhiPresetTreeContract } from "../module-page-check";
import { assertPhiCmsPresetTreeContract } from "../plugins/runtime-modules/descriptor-compiler";
import { PHI_LAYOUT } from "../theme/phi-tokens";
import { PHI_VIEWER_ACCESS_ANYONE } from "../types/access";
import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../types/cms";
import { createPhiPresetCmsInstanceIdMap } from "../types/cms-instance-id";
import type { PhiFormDescriptor } from "../types";
import {
  PHI_DIALOG_BLEED_BODY_CONFIG,
  PHI_DIALOG_BODY_CONFIG,
  PHI_DIALOG_COMMANDS_CONFIG,
  PHI_DIALOG_WIDTH,
  PHI_DIALOG_WIDTH_SINGLE_COLUMN,
  isPhiFormSingleColumn,
  resolvePhiDialogFormGeometry,
} from "./cms-dialog";
import { resolvePhiLayoutCreationPreset } from "./cms-layout-defaults";
import { createPhiCmsPresetNodes, type PhiCmsPresetDialogInput } from "./cms-preset-nodes";

/* A dialog is as wide as its Form needs: one column narrow, columns as wide as they need. */

const text = (value: string) => ({ kind: "literal", value }) as const;
const field = (key: string, placement?: PhiFormDescriptor["fields"][number]["placement"]) => ({
  key,
  fieldProviderKey: "@phis/ui/form-fields/text",
  label: text(key),
  ...(placement ? { placement } : {}),
}) as PhiFormDescriptor["fields"][number];
const form = (fields: PhiFormDescriptor["fields"], layout?: PhiFormDescriptor["layout"]) =>
  ({ fields, ...(layout ? { layout } : {}) }) as PhiFormDescriptor;

const ONE_COLUMN = form([field("name"), field("email")]);
const TWO_COLUMNS = form([field("first", PHI_FORM_SIDE_START_HALF), field("last", PHI_FORM_SIDE_END_HALF)]);

/*
 * Columns only from `wide`: below it every field is one of the house's one column (owner, 2026-11-26), as
 * the half constants place them since contracts 0.13.1. `wideOnly` keeps the template below `wide` and the
 * given ranges there, for the thirds no constant names.
 */
const wideOnly = (label: { start: number; end: number }, control: { start: number; end: number }) => ({
  label: { compact: PHI_FORM_DEFAULT_LAYOUT.label.compact, medium: PHI_FORM_DEFAULT_LAYOUT.label.medium, wide: label },
  control: { compact: PHI_FORM_DEFAULT_LAYOUT.control.compact, medium: PHI_FORM_DEFAULT_LAYOUT.control.medium, wide: control },
});
const WIDE_TWO_COLUMNS = form([
  field("language", PHI_FORM_SIDE_START_HALF),
  field("key", PHI_FORM_SIDE_END_HALF),
  field("note", PHI_FORM_STACKED_FULL),
]);
/* Halves stated at `medium` already: what the side halves were before contracts 0.13.1. */
const MEDIUM_TWO_COLUMNS = form([
  field("a", { control: { compact: { start: 1, end: 25 }, medium: { start: 1, end: 13 } } }),
  field("b", { control: { compact: { start: 1, end: 25 }, medium: { start: 13, end: 25 } } }),
]);
const WIDE_THREE_COLUMNS = form([
  field("a", wideOnly({ start: 1, end: 9 }, { start: 1, end: 9 })),
  field("b", wideOnly({ start: 9, end: 17 }, { start: 9, end: 17 })),
  field("c", wideOnly({ start: 17, end: 25 }, { start: 17, end: 25 })),
]);
/* Three columns at `spacious`, two at `wide`, one below: the ladder a Form of three columns states (contracts 0.8.15). */
const SPACIOUS_LADDER = form(["a", "b", "c"].map((key, index) => field(key, {
  control: {
    compact: { start: 1, end: 25 },
    wide: index === 2 ? { start: 1, end: 13 } : { start: 1 + index * 12, end: 13 + index * 12 },
    spacious: { start: 1 + index * 8, end: 9 + index * 8 },
  },
})));
/* Three columns at `wide`, two at `medium`, one at `compact`: the ladder the earlier three steps could write. */
const LADDER = form(["a", "b", "c", "d"].map((key) => field(key, {
  control: { compact: { start: 1, end: 25 }, medium: key === "a" || key === "c" ? { start: 1, end: 13 } : { start: 13, end: 25 },
    wide: { a: { start: 1, end: 9 }, b: { start: 9, end: 17 }, c: { start: 17, end: 25 }, d: { start: 1, end: 9 } }[key]! },
})));

describe("PHI_DIALOG_WIDTH_SINGLE_COLUMN", () => {
  it("leaves a Form the width at which its labels stand beside its fields, inside the body's inset", () => {
    expect(PHI_LAYOUT.contentMaxNarrow).toBe(PHI_FORM_RESPONSIVE_MIN_WIDTH.medium);
    expect(PHI_DIALOG_WIDTH_SINGLE_COLUMN)
      .toBe(`calc(${PHI_FORM_RESPONSIVE_MIN_WIDTH.medium}px + 2 * ${PHI_DIALOG_BODY_CONFIG.padding})`);
  });

  it("is one length, as the reading measure is: the Modal holds either inside the viewport itself", () => {
    expect(PHI_DIALOG_WIDTH).toBe(PHI_LAYOUT.contentMax);
  });
});

describe("isPhiFormSingleColumn", () => {
  it("reads the default layout and stacked fields as one column", () => {
    expect(isPhiFormSingleColumn(ONE_COLUMN)).toBe(true);
    expect(isPhiFormSingleColumn(form([field("a"), field("b", PHI_FORM_STACKED_FULL)]))).toBe(true);
    expect(isPhiFormSingleColumn(form([field("a")], PHI_FORM_STACKED_LAYOUT))).toBe(true);
  });

  it("reads a field that leaves room beside it as two columns, with or without a neighbour", () => {
    expect(isPhiFormSingleColumn(TWO_COLUMNS)).toBe(false);
    expect(isPhiFormSingleColumn(form([field("a"), field("zip", PHI_FORM_SIDE_START_HALF)]))).toBe(false);
  });

  it("asks only the widths that have columns: a half at compact alone is still one column", () => {
    const compactHalf = { label: { compact: { start: 1, end: 13 } }, control: { compact: { start: 1, end: 13 } } };
    expect(isPhiFormSingleColumn(form([field("a", {
      label: { ...compactHalf.label, medium: { start: 1, end: 25 } },
      control: { ...compactHalf.control, medium: { start: 1, end: 25 } },
    })]))).toBe(true);
    expect(isPhiFormSingleColumn(form([field("a", { control: { compact: { start: 1, end: 25 }, wide: { start: 1, end: 13 } } })])))
      .toBe(false);
  });

  it("chooses the dialog's width from it", () => {
    expect(resolvePhiDialogFormGeometry(ONE_COLUMN)).toEqual({ size: { width: PHI_DIALOG_WIDTH_SINGLE_COLUMN } });
    expect(resolvePhiDialogFormGeometry(TWO_COLUMNS)).toEqual({ size: { width: PHI_CONTAINER_BREAKPOINT_REGION }, maxSize: { width: "90vw" } });
  });
});

describe("resolvePhiFormColumnCount", () => {
  it("counts the fields of the fullest row, and the room a row leaves for more of the same width", () => {
    expect(resolvePhiFormColumnCount(ONE_COLUMN, "wide")).toBe(1);
    expect(resolvePhiFormColumnCount(TWO_COLUMNS, "compact")).toBe(1);
    expect(resolvePhiFormColumnCount(TWO_COLUMNS, "medium")).toBe(1);
    expect(resolvePhiFormColumnCount(TWO_COLUMNS, "wide")).toBe(2);
    expect(resolvePhiFormColumnCount(MEDIUM_TWO_COLUMNS, "medium")).toBe(2);
    expect(resolvePhiFormColumnCount(form([field("zip", PHI_FORM_SIDE_START_HALF)]), "wide")).toBe(2);
    expect(resolvePhiFormColumnCount(form([field("a", { control: { compact: { start: 1, end: 9 } } })]), "wide")).toBe(3);
    expect(resolvePhiFormColumnCount(WIDE_THREE_COLUMNS, "wide")).toBe(3);
    expect(resolvePhiFormColumnCount(LADDER, "compact")).toBe(1);
    expect(resolvePhiFormColumnCount(LADDER, "medium")).toBe(2);
    expect(resolvePhiFormColumnCount(LADDER, "wide")).toBe(3);
  });

  it("reads a gap narrower than the row's fields as no column", () => {
    const halvesApart = form([
      field("a", { control: { compact: { start: 1, end: 12 } } }),
      field("b", { control: { compact: { start: 13, end: 25 } } }),
    ]);
    expect(resolvePhiFormColumnCount(halvesApart, "wide")).toBe(2);
    expect(resolvePhiFormColumnCount(form([field("a", { control: { compact: { start: 1, end: 24 } } })]), "wide")).toBe(1);
  });
});

describe("resolvePhiFormColumnStep", () => {
  it("names the smallest width at which a Form has the most columns it has", () => {
    expect(resolvePhiFormColumnStep(ONE_COLUMN)).toBeNull();
    expect(resolvePhiFormColumnStep(TWO_COLUMNS)).toEqual({ mode: "wide", columns: 2 });
    expect(resolvePhiFormColumnStep(MEDIUM_TWO_COLUMNS)).toEqual({ mode: "medium", columns: 2 });
    expect(resolvePhiFormColumnStep(WIDE_TWO_COLUMNS)).toEqual({ mode: "wide", columns: 2 });
    expect(resolvePhiFormColumnStep(WIDE_THREE_COLUMNS)).toEqual({ mode: "wide", columns: 3 });
    expect(resolvePhiFormColumnStep(LADDER)).toEqual({ mode: "wide", columns: 3 });
  });
});

/*
 * A Form of columns had `PHI_DIALOG_WIDTH`: 610 around the body's inset, the Form 568 inside it. One whose
 * columns stand only at `wide` stood in one column there every time, and one whose halves stand from
 * `medium` -- the Shop's listing -- gave each label about 85px, where a long word broke inside it.
 * phis-products stated `size: { width: 980 }, maxSize: { width: "90vw" }` by hand.
 */
describe("a dialog for a Form of columns", () => {
  it("is wide enough for them, and no wider than the window allows", () => {
    expect(resolvePhiDialogFormGeometry(TWO_COLUMNS)).toEqual(resolvePhiDialogFormGeometry(WIDE_TWO_COLUMNS));
    // Columns from `medium` or only from `wide`: the same two-column dialog.
    expect(resolvePhiDialogFormGeometry(MEDIUM_TWO_COLUMNS)).toEqual(resolvePhiDialogFormGeometry(WIDE_TWO_COLUMNS));
    expect(resolvePhiDialogFormGeometry(WIDE_TWO_COLUMNS)).toEqual({
      size: { width: PHI_CONTAINER_BREAKPOINT_REGION },
      maxSize: { width: "90vw" },
    });
    expect(resolvePhiDialogFormGeometry(WIDE_THREE_COLUMNS)).toEqual({
      size: { width: PHI_LAYOUT.pageMax },
      maxSize: { width: "90vw" },
    });
    expect(resolvePhiDialogFormGeometry(LADDER).size).toEqual({ width: PHI_LAYOUT.pageMax });
  });

  it("leaves its Form a width that is safely `wide`, inside the body's base inset at its largest step", () => {
    // `PHI_SPACE.base` is a Theme variable; the house step is 21, and a Theme may set it to 34.
    for (const inset of [21, 34]) {
      expect(PHI_CONTAINER_BREAKPOINT_REGION - 2 * inset).toBeGreaterThan(PHI_FORM_RESPONSIVE_MIN_WIDTH.wide);
      // Two columns at the width from which a label stands beside its field, and the gap between them.
      expect(PHI_CONTAINER_BREAKPOINT_REGION - 2 * inset).toBeGreaterThanOrEqual(2 * PHI_FORM_RESPONSIVE_MIN_WIDTH.medium + inset);
    }
  });

  it("is not capped back to the reading measure by its Form: the Form's own cap grows with its columns", () => {
    expect(resolvePhiFormHouseMaxWidth(ONE_COLUMN)).toBe(PHI_LAYOUT.contentMax);
    expect(resolvePhiFormHouseMaxWidth(TWO_COLUMNS)).toBe(2 * PHI_LAYOUT.contentMax);
    expect(resolvePhiFormHouseMaxWidth(WIDE_TWO_COLUMNS)).toBe(2 * PHI_LAYOUT.contentMax);
    expect(resolvePhiFormHouseMaxWidth(WIDE_THREE_COLUMNS)).toBe(3 * PHI_LAYOUT.contentMax);
    // The Form fills the body of the widest dialog it is given.
    expect(resolvePhiFormHouseMaxWidth(WIDE_TWO_COLUMNS)).toBeGreaterThanOrEqual(PHI_CONTAINER_BREAKPOINT_REGION);
    expect(resolvePhiFormHouseMaxWidth(WIDE_THREE_COLUMNS)).toBeGreaterThanOrEqual(PHI_LAYOUT.pageMax);
  });

  it("falls back on a narrow window by the Form's own width: two columns at `wide`, one below", () => {
    const layout = resolvePhiFormLayout(WIDE_TWO_COLUMNS.layout);
    const entries = WIDE_TWO_COLUMNS.fields.map((entry) => ({ key: entry.key, placement: entry.placement, inFlow: true, hasLabel: true }));
    const wide = resolvePhiFormGridPlacement(layout, entries, "wide").placements;
    const medium = resolvePhiFormGridPlacement(layout, entries, "medium").placements;
    expect(wide.get("language")!.labelRow).toBe(wide.get("key")!.labelRow);
    expect(medium.get("key")!.labelRow).toBeGreaterThan(medium.get("language")!.labelRow);
  });

  it("puts three columns at `spacious` in the widest dialog, and falls back three, two, one at 987 and 610", () => {
    expect(resolvePhiFormColumnStep(SPACIOUS_LADDER)).toEqual({ mode: "spacious", columns: 3 });
    expect(resolvePhiDialogFormGeometry(SPACIOUS_LADDER).size).toEqual({ width: PHI_LAYOUT.pageMax });
    // The 1220 dialog leaves its Form more than 987 inside the largest inset a Theme sets.
    expect(PHI_LAYOUT.pageMax - 2 * 34).toBeGreaterThan(PHI_FORM_RESPONSIVE_MIN_WIDTH.spacious);
    expect(resolvePhiFormColumnCount(SPACIOUS_LADDER, "spacious")).toBe(3);
    expect(resolvePhiFormColumnCount(SPACIOUS_LADDER, "wide")).toBe(2);
    expect(resolvePhiFormColumnCount(SPACIOUS_LADDER, "medium")).toBe(1);
    expect(PHI_FORM_RESPONSIVE_MIN_WIDTH).toEqual({ medium: 377, wide: 610, spacious: 987 });
  });

  it("falls back three, two, one across the steps a descriptor has", () => {
    const layout = resolvePhiFormLayout(LADDER.layout);
    const entries = LADDER.fields.map((entry) => ({ key: entry.key, placement: entry.placement, inFlow: true, hasLabel: false }));
    const rows = (mode: "compact" | "medium" | "wide") => {
      const { placements } = resolvePhiFormGridPlacement(layout, entries, mode);
      return new Set(["a", "b", "c", "d"].map((key) => placements.get(key)!.controlRow)).size;
    };
    expect([rows("wide"), rows("medium"), rows("compact")]).toEqual([2, 2, 4]);
  });
});

const page: PhiCmsPageNode = {
  id: 7,
  siteId: 3,
  areaMask: 2,
  path: "/admin/example",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 2,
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
};

const ids = createPhiPresetCmsInstanceIdMap({
  domain: "page",
  ownerModuleId: "@phis/ui/modules/dialog-width-test",
  presetKey: "dialog-width-test",
}, ["overlay", "body", "footer", "commands", "form", "secondForm", "wrapper", "header", "tabs"]);

const FORM_ID = "@phis/ui/modules/dialog-width-test/forms/one";

function dialogTree(input: { form?: PhiFormDescriptor; config?: Record<string, unknown> }): PhiResolvedCmsPageTree {
  const nodes = createPhiCmsPresetNodes(page);
  const dialog = nodes.dialog({
    id: ids.overlay,
    bodyLayoutNodeId: ids.body,
    sortOrder: 0,
    label: "dialog",
    config: { title: "Dialog", ...input.config },
    ...(input.form ? { body: { form: { descriptor: input.form } } } : {}),
  });
  return {
    page: nodes.page({}),
    pageMeta: { title: { msgId: 0, source: "Example", value: "Example" }, description: null },
    regions: [],
    overlays: [dialog.overlay],
    layoutNodes: dialog.layouts,
    contentWidgets: [nodes.widget({
      typeKey: "form",
      id: ids.form,
      parentLayoutNodeId: ids.body,
      slotIndex: 0,
      label: "form",
      config: { formId: FORM_ID },
    })],
  };
}

describe("dialog on createPhiCmsPresetNodes", () => {
  it("states the width of the Form it is handed as its size, and the reading measure without one", () => {
    expect(dialogTree({ form: ONE_COLUMN }).overlays[0]!.config.size).toEqual({ width: PHI_DIALOG_WIDTH_SINGLE_COLUMN });
    expect(dialogTree({ form: TWO_COLUMNS }).overlays[0]!.config.size).toEqual({ width: PHI_CONTAINER_BREAKPOINT_REGION });
    expect(dialogTree({}).overlays[0]!.config.size).toEqual({ width: PHI_DIALOG_WIDTH });
    expect("width" in dialogTree({}).overlays[0]!.config).toBe(false);
  });

  it("keeps a size the caller states, whole", () => {
    const wide = { width: 960 };
    expect(dialogTree({ form: ONE_COLUMN, config: { size: wide } }).overlays[0]!.config.size).toBe(wide);
  });

  it("states the room a Form's `wide` columns need, with the window's limit, and keeps the caller's limit", () => {
    const config = dialogTree({ form: WIDE_TWO_COLUMNS }).overlays[0]!.config;
    expect(config.size).toEqual({ width: PHI_CONTAINER_BREAKPOINT_REGION });
    expect(config.maxSize).toEqual({ width: "90vw" });
    expect(dialogTree({ form: ONE_COLUMN }).overlays[0]!.config).not.toHaveProperty("maxSize");
    const limit = { width: "80vw" };
    expect(dialogTree({ form: WIDE_TWO_COLUMNS, config: { maxSize: limit } }).overlays[0]!.config.maxSize).toBe(limit);
  });
});

/*
 * What a dialog may say about itself besides its width: the body's kind and edge, the footer's label, and
 * no width at all. Each is built to pass the descriptor compiler's dialog checks as it is built.
 */
describe("dialog's body, footer and stated width", () => {
  const build = (input: Partial<Omit<PhiCmsPresetDialogInput, "headerTabs">>) => {
    const nodes = createPhiCmsPresetNodes(page);
    const dialog = nodes.dialog({
      id: ids.overlay,
      bodyLayoutNodeId: ids.body,
      sortOrder: 0,
      label: "dialog",
      config: { title: "Dialog" },
      commands: {
        footerLayoutNodeId: ids.footer,
        widgetId: ids.commands,
        label: "dialog commands",
        config: { key: "dialog-commands", buttons: [] },
      },
      ...input,
    });
    const tree: PhiResolvedCmsPageTree = {
      page: nodes.page({}),
      pageMeta: { title: { msgId: 0, source: "Example", value: "Example" }, description: null },
      regions: [],
      overlays: [dialog.overlay],
      layoutNodes: dialog.layouts,
      contentWidgets: dialog.widgets,
    };
    const body = dialog.layouts.find((layout) => layout.id === ids.body)!;
    const footer = dialog.layouts.find((layout) => layout.id === ids.footer);
    return { dialog, tree, body, footer, findings: checkPhiPresetTreeContract(tree, { page }) };
  };

  it("builds a vertical Flex body under the panel preset, with the dialog's ground over what the caller adds", () => {
    const { body, footer, dialog, findings } = build({
      body: { config: { anchor: { horizontal: "left", vertical: "top" }, padding: 0, surface: null } },
    });
    expect(findings).toEqual([]);
    // The node the panel preset makes of a vertical Flex with that config, and nothing else.
    expect(body).toEqual(createPhiCmsPresetNodes(page).layout({
      typeKey: "flex-vertical",
      id: ids.body,
      parentLayoutNodeId: null,
      slotIndex: 0,
      label: "dialog body",
      creationPreset: { layoutKind: "verticalflex", preset: "panel" },
      config: { anchor: { horizontal: "left", vertical: "top" }, ...PHI_DIALOG_BODY_CONFIG },
    }));
    expect(body.label).toBe("dialog body");
    expect(footer?.label).toBe("dialog footer");
    expect(dialog.widgets[0]!.config).toMatchObject(PHI_DIALOG_COMMANDS_CONFIG);
  });

  it("builds a Content body without a creation preset, inset or bled to the edges", () => {
    const inset = build({ body: { typeKey: "content" } });
    expect(inset.findings).toEqual([]);
    expect(inset.body.config).toEqual(PHI_DIALOG_BODY_CONFIG);

    const bleed = build({ body: { typeKey: "content", variant: "bleed", label: "image" } });
    expect(bleed.findings).toEqual([]);
    expect(bleed.body.config).toEqual(PHI_DIALOG_BLEED_BODY_CONFIG);
    expect(bleed.body.label).toBe("image");
  });

  it("builds a Stack body with the ground and the inset and no margin, which a Stack does not have", () => {
    const { body, findings } = build({
      body: { typeKey: "stack", config: { mountPolicy: "eager", defaultActiveSlotKey: "slot_0" } },
    });
    expect(findings).toEqual([]);
    expect(body.config).toEqual({
      mountPolicy: "eager",
      defaultActiveSlotKey: "slot_0",
      surface: PHI_DIALOG_BODY_CONFIG.surface,
      padding: PHI_DIALOG_BODY_CONFIG.padding,
    });
  });

  it("labels the footer as it is told, and carries the toolbar's flags", () => {
    const { footer, dialog } = build({
      commands: {
        footerLayoutNodeId: ids.footer,
        widgetId: ids.commands,
        label: "Save the thing",
        footerLabel: "Save the thing",
        flags: 4,
        config: { key: "dialog-commands", buttons: [] },
      },
    });
    expect(footer?.label).toBe("Save the thing");
    expect(footer?.config).toEqual(resolvePhiLayoutCreationPreset("flex", "overlay-actions"));
    expect(dialog.widgets[0]!.flags).toBe(4);
  });

  it("holds the footer to exactly one primary button, except a footer of dismissals", () => {
    const withButtons = (buttons: Record<string, unknown>[]) => build({
      commands: {
        footerLayoutNodeId: ids.footer,
        widgetId: ids.commands,
        label: "dialog commands",
        config: { key: "dialog-commands", buttons: buttons as never },
      },
    }).findings.map((finding) => finding.message);
    const cancel = { key: "cancel", emits: [], label: "Cancel", action: "cancel" };
    const save = { key: "save", emits: [], label: "Save", action: "save" };
    expect(withButtons([cancel, save])).toEqual([
      expect.stringContaining('have no highlighted button; the main one ("Cancel", "Save") needs `variant: "primary"`'),
    ]);
    expect(withButtons([cancel, { ...save, variant: "primary" }])).toEqual([]);
    expect(withButtons([{ ...cancel, variant: "primary" }, { ...save, variant: "primary" }])).toEqual([
      expect.stringContaining('2 highlighted buttons ("Cancel", "Save")'),
    ]);
    expect(withButtons([{ ...cancel, action: "close", label: "Close" }])).toEqual([]);
    expect(withButtons([{ key: "close", label: "Close", emits: [{ capabilityId: "close", value: null }] }])).toEqual([]);
  });

  it("states no width at `size: null`, a Form handed over or not, and keeps the rest of its config", () => {
    for (const form of [undefined, { descriptor: WIDE_TWO_COLUMNS }]) {
      const { dialog, findings } = build({
        body: form ? { form } : {},
        config: { title: "Dialog", size: null, controlSize: "large" },
      });
      expect(findings).toEqual([]);
      expect(dialog.overlay.config).toEqual({ title: "Dialog", controlSize: "large" });
    }
  });
});

/** The Forms by id, as the compiler holds the ones its Modules ship. */
const forms = (descriptor: PhiFormDescriptor) => new Map([[FORM_ID, { descriptor }]]);

describe("the descriptor compiler's dialog width", () => {

  it("refuses a one-column Form at the default full width", () => {
    expect(() => assertPhiCmsPresetTreeContract(dialogTree({}), page, forms(ONE_COLUMN)))
      .toThrow(/one-column Form .* PHI_DIALOG_WIDTH_SINGLE_COLUMN/u);
  });

  it("refuses a Form of columns at the default width", () => {
    expect(() => assertPhiCmsPresetTreeContract(dialogTree({}), page, forms(WIDE_TWO_COLUMNS)))
      .toThrow(/of several columns .*PHI_DIALOG_WIDTH/u);
    expect(() => assertPhiCmsPresetTreeContract(dialogTree({}), page, forms(TWO_COLUMNS)))
      .toThrow(/of several columns .*PHI_DIALOG_WIDTH/u);
    expect(() => assertPhiCmsPresetTreeContract(dialogTree({ form: WIDE_TWO_COLUMNS }), page, forms(WIDE_TWO_COLUMNS)))
      .not.toThrow();
  });

  it("passes the width `dialog` chose, a stated width and a Form it cannot see", () => {
    expect(() => assertPhiCmsPresetTreeContract(dialogTree({ form: ONE_COLUMN }), page, forms(ONE_COLUMN))).not.toThrow();
    expect(() => assertPhiCmsPresetTreeContract(dialogTree({ form: TWO_COLUMNS }), page, forms(TWO_COLUMNS))).not.toThrow();
    expect(() => assertPhiCmsPresetTreeContract(dialogTree({ config: { size: { width: 720 } } }), page, forms(ONE_COLUMN)))
      .not.toThrow();
    expect(() => assertPhiCmsPresetTreeContract(dialogTree({}), page, new Map())).not.toThrow();
  });
});

/*
 * The same rules from the verify-time door, as findings: what a Module runs in its own tests with its own
 * Forms (THIRD_PARTY_MODULES.md, "Checking a Page preset"). phis-shop 0.8.13 shipped a dialog of two
 * one-column Forms at the default width; the compiler refused it on a live Site, the package's tests could not.
 */
describe("checkPhiPresetTreeContract", () => {
  const SECOND_FORM_ID = "@phis/ui/modules/dialog-width-test/forms/two";
  const definitions = (descriptor: PhiFormDescriptor) => [
    { formId: FORM_ID, descriptor },
    { formId: SECOND_FORM_ID, descriptor },
  ];
  /** Two Forms in one dialog body, as the shop's Gallery dialog held them. */
  function twoFormDialog(size?: Record<string, unknown>): PhiResolvedCmsPageTree {
    const tree = dialogTree(size === undefined ? {} : { config: { size } });
    const first = tree.contentWidgets[0]!;
    return {
      ...tree,
      contentWidgets: [first, { ...first, id: ids.secondForm, slotIndex: 1, label: "second form", config: { formId: SECOND_FORM_ID } }],
    };
  }

  it("reports a dialog at PHI_DIALOG_WIDTH holding only one-column Forms, on the Overlay", () => {
    const findings = checkPhiPresetTreeContract(twoFormDialog(), { page, forms: definitions(ONE_COLUMN) });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ node: ids.overlay });
    expect(findings[0]!.message).toMatch(/one-column Form .* PHI_DIALOG_WIDTH_SINGLE_COLUMN/u);
    // The compiler throws the same words.
    expect(() => assertPhiCmsPresetTreeContract(twoFormDialog(), page, new Map(definitions(ONE_COLUMN).map((entry) => [entry.formId, entry]))))
      .toThrow(findings[0]!.message);
  });

  it("finds nothing where the width is stated or no Form is handed over, and a Form of columns at the default", () => {
    expect(checkPhiPresetTreeContract(twoFormDialog({ width: PHI_DIALOG_WIDTH_SINGLE_COLUMN }), { page, forms: definitions(ONE_COLUMN) }))
      .toEqual([]);
    expect(checkPhiPresetTreeContract(twoFormDialog({ width: 960 }), { page, forms: definitions(ONE_COLUMN) })).toEqual([]);
    expect(checkPhiPresetTreeContract(twoFormDialog(), { page, forms: definitions(TWO_COLUMNS) })).toHaveLength(1);
    expect(checkPhiPresetTreeContract(twoFormDialog(), { page })).toEqual([]);
  });

  it("takes the Forms by id as the compiler holds them, too", () => {
    expect(checkPhiPresetTreeContract(dialogTree({}), { page, forms: forms(ONE_COLUMN) })).toHaveLength(1);
  });

  it("holds the tree to the rest of the contract as well, finding by finding", () => {
    const tree = dialogTree({ form: ONE_COLUMN });
    const broken: PhiResolvedCmsPageTree = {
      ...tree,
      page: { ...tree.page, path: "/admin/elsewhere" },
      contentWidgets: [{ ...tree.contentWidgets[0]!, parentLayoutNodeId: ids.secondForm }],
    };
    expect(checkPhiPresetTreeContract(broken, { page }).map((finding) => finding.message)).toEqual([
      "Preset loader returned a Page outside its requested context.",
      `Preset widget "${ids.form}" has unresolved parent "${ids.secondForm}".`,
    ]);
  });
});

/*
 * An Overlay is sized like a block, and the two spellings it had before -- the Modal's `width`, the
 * Drawer's one length -- are read by nothing. A preset still writing them is told so rather than opening
 * at a width nobody chose.
 */
describe("the descriptor compiler's Overlay geometry", () => {
  it("refuses a `width`, and names the spelling that replaces it", () => {
    const findings = checkPhiPresetTreeContract(dialogTree({ form: ONE_COLUMN, config: { width: 420 } }), { page });
    expect(findings.map((finding) => finding.message)).toEqual([
      expect.stringMatching(/states `width`; an Overlay is sized like a block\. State `size: \{ width \}`/u),
    ]);
    expect(findings[0]).toMatchObject({ node: ids.overlay });
  });

  it("refuses one bare length for size, minSize or maxSize, and passes the pairs", () => {
    for (const key of ["size", "minSize", "maxSize"]) {
      expect(checkPhiPresetTreeContract(dialogTree({ form: ONE_COLUMN, config: { [key]: 377 } }), { page })
        .map((finding) => finding.message)).toEqual([expect.stringContaining(`states \`${key}\` as one length`)]);
    }
    expect(checkPhiPresetTreeContract(dialogTree({
      form: ONE_COLUMN,
      config: { size: { width: 420 }, minSize: { width: 400 }, maxSize: { width: "90vw" } },
    }), { page })).toEqual([]);
  });
});

/*
 * A dialog's Form stands in the body itself (OVERLAYS.md, "The imperative exemption, and how narrow it is"). The Builder's Area
 * settings wrapped its Form in a `panel` Flex of its own; the second inset left the Form under 377px, and
 * its labels stood above the fields in a dialog sized to keep them beside.
 */
describe("the descriptor compiler's dialog Form placement", () => {
  /** The dialog with a Layout of its own between the body and the Form. */
  function wrappedDialog(wrapperConfig: Record<string, unknown>, extraChildren = 0): PhiResolvedCmsPageTree {
    const tree = dialogTree({ form: ONE_COLUMN });
    const nodes = createPhiCmsPresetNodes(page);
    const wrapper = nodes.layout({
      typeKey: "flex-vertical",
      id: ids.wrapper,
      parentLayoutNodeId: ids.body,
      slotIndex: 0,
      label: "wrapper",
      config: wrapperConfig,
    });
    const first = { ...tree.contentWidgets[0]!, parentLayoutNodeId: ids.wrapper };
    const others = Array.from({ length: extraChildren }, (_, index) => ({
      ...first,
      id: ids.secondForm,
      slotIndex: index + 1,
      label: "second form",
    }));
    return { ...tree, layoutNodes: [...tree.layoutNodes, wrapper], contentWidgets: [first, ...others] };
  }

  it("refuses a Layout that wraps the Form alone, and one that insets it, on the Overlay", () => {
    const alone = checkPhiPresetTreeContract(wrappedDialog({}), { page });
    expect(alone).toHaveLength(1);
    expect(alone[0]).toMatchObject({ node: ids.overlay });
    expect(alone[0]!.message).toMatch(/puts Layout ".*" between its body and the Form .* holds nothing else\. A dialog's Form stands in the body itself/u);
    const inset = checkPhiPresetTreeContract(wrappedDialog({ padding: PHI_DIALOG_BODY_CONFIG.padding }, 1), { page });
    expect(inset.map((finding) => finding.message)).toEqual([
      expect.stringContaining('and that Layout insets it ("padding")'),
      expect.stringContaining('and that Layout insets it ("padding")'),
    ]);
    // The compiler throws the same words.
    expect(() => assertPhiCmsPresetTreeContract(wrappedDialog({}), page)).toThrow(alone[0]!.message);
  });

  it("passes a Form in the body, a Layout that groups two Forms without an inset, and a Drawer", () => {
    expect(checkPhiPresetTreeContract(dialogTree({ form: ONE_COLUMN }), { page })).toEqual([]);
    expect(checkPhiPresetTreeContract(wrappedDialog({ padding: 0 }, 1), { page })).toEqual([]);
    const drawer = wrappedDialog({ padding: PHI_DIALOG_BODY_CONFIG.padding });
    expect(checkPhiPresetTreeContract({
      ...drawer,
      overlays: drawer.overlays.map((overlay) => ({ ...overlay, overlayType: "drawer" as const })),
    }, { page })).toEqual([]);
  });
});


describe("canonical dialog Header tabs", () => {
  const common = { id: ids.overlay, bodyLayoutNodeId: ids.body, sortOrder: 0, label: "Example", config: { title: "Example" } };
  const headerTabs = { layoutNodeId: ids.header, widgetId: ids.tabs, label: "Example sections", scope: "page" as const };
  function build() {
    const dialog = createPhiCmsPresetNodes(page).dialog({ ...common, headerTabs, body: { typeKey: "stack", config: { defaultActiveSlotKey: "slot_1", mountPolicy: "eager" } } });
    const tree = { ...dialogTree({}), overlays: [dialog.overlay], layoutNodes: dialog.layouts, contentWidgets: dialog.widgets };
    return { dialog, tree, tabs: dialog.widgets[0]! };
  }
  it("generates normal Header/Stack/Tab nodes with Stack-owned captions and selection", () => {
    const { dialog, tree, tabs } = build();
    expect(checkPhiPresetTreeContract(tree)).toEqual([]);
    expect(dialog.overlay.headerLayoutNodeId).toBe(ids.header);
    expect(parsePhiCmsOverlayConfig(dialog.overlay.config).headerTabs).toEqual({ tabsWidgetId: ids.tabs, stackLayoutNodeId: ids.body, label: headerTabs.label });
    expect(tabs.parentLayoutNodeId).toBe(ids.header);
    expect(dialog.layouts.find((node) => node.id === ids.header)?.config).toEqual({ anchor: { horizontal: "center", vertical: "bottom" }, gap: 0, padding: 0 });
    expect(tabs.config).not.toHaveProperty("value");
    expect(tabs.config).not.toHaveProperty("options");
    expect(tabs.config).not.toHaveProperty("size");
    expect(dialog.layouts.find((node) => node.id === ids.body)?.config).toMatchObject({ defaultActiveSlotKey: "slot_1", mountPolicy: "eager" });
    expect(tabs.config.signalRoutes).toMatchObject({
      emits: [
        { capabilityId: "stackMeta", channel: "stackMeta", action: "activate", receiver: createPhiSignalAddress("cms", ids.body) },
        { capabilityId: "activeSlotIndex", channel: "activeSlotIndex", action: "change", receiver: createPhiSignalAddress("cms", ids.body) },
      ],
      listens: [{ capabilityId: "stackMeta", channel: "stackMeta", action: "change", receiver: "broadcast" }],
    });
  });
  it("accepts the same explicit normal Header/Stack binding in a Drawer", () => {
    const { tree, dialog } = build();
    const nodes = createPhiCmsPresetNodes(page);
    tree.overlays = [nodes.overlay({
      id: ids.overlay, overlayType: "drawer", headerLayoutNodeId: ids.header, bodyLayoutNodeId: ids.body,
      sortOrder: 0, label: "Drawer sections", config: dialog.overlay.config,
    })];
    expect(checkPhiPresetTreeContract(tree)).toEqual([]);
  });
  it("defaults absent bindings to null, rejects malformed bindings and parses them as no tabbed Header", () => {
    expect(parsePhiCmsOverlayConfig({}).headerTabs).toBeNull();
    for (const headerTabs of [false, {}, { tabsWidgetId: ids.tabs, stackLayoutNodeId: ids.body, label: "Sections", centered: false }, { tabsWidgetId: ids.tabs, stackLayoutNodeId: ids.body, label: " " }, { tabsWidgetId: "bad", stackLayoutNodeId: ids.body, label: "Sections" }]) {
      expect(() => readPhiDialogHeaderTabsBinding(headerTabs)).toThrow(/headerTabs/);
      expect(parsePhiCmsOverlayConfig({ headerTabs }).headerTabs).toBeNull();
    }
  });
  it("rejects custom Header plus canonical tabs and a non-Stack Body in types and at runtime", () => {
    const nodes = createPhiCmsPresetNodes(page);
    // @ts-expect-error A custom Header and canonical Header tabs are mutually exclusive.
    const both: PhiCmsPresetDialogInput = { ...common, headerTabs, headerLayoutNodeId: ids.header, body: { typeKey: "stack" } };
    // @ts-expect-error Canonical Header tabs require a Stack Body.
    const nonStack: PhiCmsPresetDialogInput = { ...common, headerTabs, body: { typeKey: "content" } };
    // @ts-expect-error Canonical Header tabs require an explicit Body.
    const noBody: PhiCmsPresetDialogInput = { ...common, headerTabs };
    for (const input of [both, nonStack, noBody]) expect(() => nodes.dialog(input)).toThrow(/headerTabs/);
    expect(() => nodes.dialog({ ...common, config: { headerTabs: {} } })).toThrow(/helper option/);
  });
  it.each(["header", "tabs", "stack", "outside", "routes", "scope", "label", "options", "stacked", "extra-route", "header-size", "header-body-alias"])("refuses an invalid %s binding or topology", (failure) => {
    const { tree, tabs, dialog } = build();
    if (failure === "extra-route") {
      const routes = tabs.config.signalRoutes as { emits: unknown[] };
      routes.emits.push(routes.emits[0]);
    }
    if (failure === "header-size") dialog.layouts.find((node) => node.id === ids.header)!.config.size = { width: "fit-content" };
    if (failure === "header-body-alias") dialog.overlay.headerLayoutNodeId = ids.body;
    if (failure === "header") dialog.overlay.headerLayoutNodeId = ids.wrapper;
    if (failure === "tabs") dialog.overlay.config.headerTabs = { tabsWidgetId: ids.form, stackLayoutNodeId: ids.body, label: "Sections" };
    if (failure === "stack") dialog.overlay.config.headerTabs = { tabsWidgetId: ids.tabs, stackLayoutNodeId: ids.header, label: "Sections" };
    if (failure === "outside") tabs.parentLayoutNodeId = ids.body;
    if (failure === "routes") tabs.config.signalRoutes = {};
    if (failure === "scope") {
      const routes = tabs.config.signalRoutes as { listens: Array<{ scope: string }> };
      routes.listens[0]!.scope = "area";
    }
    if (failure === "label") dialog.overlay.config.headerTabs = { tabsWidgetId: ids.tabs, stackLayoutNodeId: ids.body, label: "" };
    if (failure === "options") tabs.config.options = [{ value: "0", label: "Invented" }];
    if (failure === "stacked") dialog.layouts.find((node) => node.id === ids.body)!.config.slotDisplay = "stacked";
    expect(checkPhiPresetTreeContract(tree).some((finding) => finding.message.includes("headerTabs"))).toBe(true);
  });
});
