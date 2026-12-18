import { describe, expect, it } from "vitest";

import { PhiCmsLayoutType } from "../constants/cms-layout-type-keys";
import { PhiCmsWidgetType } from "../constants/cms-widget-types";
import { PhiCmsRegionType } from "../constants/phi-cms";
import { PHI_PAGE, PHI_SPACE } from "../theme/antd-css-var-contract";
import type { PhiResolvedCmsPageTree } from "../types/cms";
import { resolvePhiCmsAreaMask } from "../constants/cms-areas";
import { checkPhiPagePresetLayout } from "./page-layout-check";
import { resolvePhiPageInsetConfig } from "./page-inset";
import { PHI_SURFACE_CARD } from "./surface-presets";

/* A Page as the rule wants it, and one step off it per test. */

const CARD = { background: { base: { kind: "color", color: "var(--phi-color-bg-container)" } } };

function layout(id: number, parent: number | null, typeKey: string, config: Record<string, unknown>, label = `l${id}`) {
  return { id, parentLayoutNodeId: parent, widgetType: `x/${typeKey}`, config, label } as never;
}

const PUBLIC = resolvePhiCmsAreaMask("public");

function form(parentLayoutNodeId: number, config: Record<string, unknown> = {}) {
  return { id: 8, label: "Page Form", widgetType: PhiCmsWidgetType.Form, parentLayoutNodeId, config };
}

function page(overrides: {
  content?: Record<string, unknown>;
  nodes?: unknown[];
  widgets?: unknown[];
  overlays?: unknown[];
  hero?: boolean;
  areaMask?: number;
} = {}) {
  const areaMask = overrides.areaMask ?? PUBLIC;
  return {
    page: { areaMask } as never,
    overlays: overrides.overlays ?? [],
    contentWidgets: overrides.widgets ?? [],
    regions: [
      ...(overrides.hero ? [{ id: -2, regionType: PhiCmsRegionType.Hero, rootLayoutNodeId: 10, config: {} }] : []),
      { id: -1, regionType: PhiCmsRegionType.Content, rootLayoutNodeId: 1,
        config: { ...resolvePhiPageInsetConfig(areaMask), ...overrides.content } },
    ],
    layoutNodes: [
      layout(1, null, "content", {}),
      layout(2, 1, "flex-vertical", { gap: PHI_SPACE.base, padding: 0 }),
      layout(3, 2, "flex-vertical", { padding: PHI_SPACE.md, surface: CARD }),
      layout(4, 2, "grid", { padding: 0 }),
      ...(overrides.nodes ?? []),
    ],
  } as unknown as PhiResolvedCmsPageTree;
}

describe("checkPhiPagePresetLayout", () => {
  it("passes a Page built by the rule", () => {
    expect(checkPhiPagePresetLayout(page())).toEqual([]);
  });

  it.each([undefined, null, {}, { title: "Heading alone" }, { presentation: "transparent" }])(
    "requires a Form card in a bare Page Layout when card config is %j",
    (card) => {
      const findings = checkPhiPagePresetLayout(page({ widgets: [form(2, { card })] }));
      expect(findings).toEqual([{ node: "Page Form", message: expect.stringContaining('presentation: "wash"') }]);
    },
  );

  it.each(["wash", "panel", "card"])("accepts a Form's own %s card", (presentation) => {
    expect(checkPhiPagePresetLayout(page({ widgets: [form(2, { card: { presentation } })] }))).toEqual([]);
  });

  it("looks through nested Layouts to the Form's Surface ancestor", () => {
    expect(checkPhiPagePresetLayout(page({
      nodes: [layout(5, 3, "flex-vertical", {})],
      widgets: [form(5)],
    }))).toEqual([]);
    const findings = checkPhiPagePresetLayout(page({
      nodes: [layout(5, 2, "flex-vertical", { surface: {} })],
      widgets: [form(5)],
    }));
    expect(findings.map(({ node }) => node)).toEqual(["Page Form"]);
  });

  it("finds a bare Form even when another Form on the Page has a Surface", () => {
    const findings = checkPhiPagePresetLayout(page({
      widgets: [form(3), { ...form(2), id: 9, label: "Bare Form" }],
    }));
    expect(findings.map(({ node }) => node)).toEqual(["Bare Form"]);
  });

  it("only follows ancestors that lead to a Page Region", () => {
    expect(checkPhiPagePresetLayout(page({
      nodes: [layout(5, 6, "flex-vertical", {}), layout(6, 5, "flex-vertical", {})],
      widgets: [form(5), { ...form(99), id: 9 }],
    }))).toEqual([]);
  });

  it("accepts a Region Surface surrounding the Form", () => {
    expect(checkPhiPagePresetLayout(page({ content: { surface: CARD }, widgets: [form(2)] }))).toEqual([]);
  });

  it("accepts the Surface of a Split Card half, as on the public Login Page", () => {
    const splitCard = (config: Record<string, unknown>) => ({
      id: 5, parentLayoutNodeId: 2, config, label: "split card",
      widgetType: PhiCmsLayoutType.SplitCard,
    });
    const check = (config: Record<string, unknown>) => checkPhiPagePresetLayout(page({
      nodes: [splitCard(config), layout(6, 5, "flex-vertical", {})],
      widgets: [form(6)],
    }));
    expect(check({ surface: PHI_SURFACE_CARD })).toEqual([]);
    expect(check({}).map(({ node }) => node)).toEqual(["Page Form"]);
  });

  it.each(["headerLayoutNodeId", "bodyLayoutNodeId", "footerLayoutNodeId"])(
    "leaves Forms nested under an Overlay's %s to the Overlay",
    (root) => {
      expect(checkPhiPagePresetLayout(page({
        nodes: [layout(5, null, "flex-vertical", {}), layout(6, 5, "flex-vertical", {})],
        widgets: [form(6)],
        overlays: [{ [root]: 5 }],
      }))).toEqual([]);
    },
  );

  it("only checks the Core Form Widget type", () => {
    expect(checkPhiPagePresetLayout(page({
      widgets: [
        { ...form(2), widgetType: PhiCmsWidgetType.Card },
        { ...form(2), widgetType: "@example/widgets/form" },
      ],
    }))).toEqual([]);
  });

  it("wants the Theme's Page inset on the content Region, all four sides", () => {
    expect(checkPhiPagePresetLayout(page({ content: { paddingBottom: undefined } }))).toHaveLength(1);
    const fixed = { paddingTop: PHI_SPACE.md, paddingRight: PHI_SPACE.md, paddingBottom: PHI_SPACE.md, paddingLeft: PHI_SPACE.md };
    expect(checkPhiPagePresetLayout(page({ content: fixed }))).toHaveLength(1);
  });

  it("wants Public's inset in Public and the signed-in one elsewhere", () => {
    const app = resolvePhiCmsAreaMask("app");
    expect(checkPhiPagePresetLayout(page({ areaMask: app }))).toEqual([]);
    expect(checkPhiPagePresetLayout(page({ areaMask: app, content: resolvePhiPageInsetConfig(PUBLIC) }))).toHaveLength(1);
    expect(checkPhiPagePresetLayout(page({ content: resolvePhiPageInsetConfig(app) }))).toHaveLength(1);
  });

  it("wants a band under the Header on the base step in Public and the small step elsewhere", () => {
    const app = resolvePhiCmsAreaMask("app");
    const band = (areaMask: number, side: unknown) => checkPhiPagePresetLayout({
      ...page({ areaMask }),
      regions: [
        ...page({ areaMask }).regions,
        { id: -3, regionType: PhiCmsRegionType.HeaderBottom, rootLayoutNodeId: 20, config: {} },
      ],
      layoutNodes: [
        ...page({ areaMask }).layoutNodes,
        layout(20, null, "flex", { padding: 0, paddingLeft: side, paddingRight: side }),
      ],
    } as unknown as PhiResolvedCmsPageTree);
    expect(band(PUBLIC, PHI_SPACE.base)).toEqual([]);
    expect(band(PUBLIC, PHI_SPACE.sm)).toHaveLength(1);
    expect(band(app, PHI_SPACE.sm)).toEqual([]);
    expect(band(app, PHI_SPACE.base)).toHaveLength(1);
  });

  it("refuses a distance spelled out", () => {
    const findings = checkPhiPagePresetLayout(page({ nodes: [layout(5, 2, "flex-vertical", { gap: "clamp(0px, 2vw, 8px)" })] }));
    expect(findings.map((finding) => finding.node)).toEqual(["l5"]);
  });

  it("refuses padding without a Surface, and a grid that keeps its default inset", () => {
    const findings = checkPhiPagePresetLayout(page({ nodes: [
      layout(5, 2, "flex-vertical", { padding: PHI_SPACE.md }),
      layout(6, 2, "grid", {}),
    ] }));
    expect(findings.map((finding) => finding.node)).toEqual(["l5", "l6"]);
  });

  it("takes the Theme's Page inset as a distance, on a column with a Surface", () => {
    const inset = { paddingTop: PHI_PAGE.padding.top, paddingRight: PHI_PAGE.padding.right,
      paddingBottom: PHI_PAGE.padding.bottom, paddingLeft: PHI_PAGE.padding.left };
    expect(checkPhiPagePresetLayout(page({ nodes: [layout(5, 2, "flex-vertical", { ...inset, surface: CARD })] }))).toEqual([]);
    expect(checkPhiPagePresetLayout(page({ nodes: [layout(5, 2, "flex-vertical", inset)] })).map((f) => f.node)).toEqual(["l5"]);
  });

  it("leaves a dialog's footer to the dialog contract, and only an Overlay's footer", () => {
    const footer = layout(7, null, "flex", { padding: PHI_SPACE.base });
    const tree = page({ nodes: [footer] });
    expect(checkPhiPagePresetLayout(tree).map((f) => f.node)).toEqual(["l7"]);
    (tree as unknown as { overlays: unknown[] }).overlays = [{ footerLayoutNodeId: 7 }];
    expect(checkPhiPagePresetLayout(tree)).toEqual([]);
  });

  it("leaves emphasis to the author but for a Hero's bottom beside heroOverlap", () => {
    expect(checkPhiPagePresetLayout(page({ nodes: [layout(5, 2, "flex-vertical", { padding: PHI_SPACE.xl, surface: CARD })] })))
      .toHaveLength(1);
    expect(checkPhiPagePresetLayout(page({
      hero: true,
      content: { heroOverlap: PHI_SPACE.lg },
      nodes: [layout(10, null, "flex-vertical", { padding: PHI_SPACE.md, paddingBottom: PHI_SPACE.xl, surface: CARD })],
    }))).toEqual([]);
  });

  it("wants one vertical Flex as the Page column", () => {
    const tree = page();
    (tree.layoutNodes[1] as { widgetType: string }).widgetType = "x/grid";
    expect(checkPhiPagePresetLayout(tree).some((finding) => finding.message.includes("Page column"))).toBe(true);
  });

  it("refuses a Grid of five columns, naming the node and the parser's message", () => {
    const findings = checkPhiPagePresetLayout(page({ nodes: [
      layout(5, 2, "grid", { padding: 0, columns: { compact: 1, medium: 2, wide: 5 } }, "five"),
    ] }));
    expect(findings).toHaveLength(1);
    expect(findings[0].node).toBe("five");
    expect(findings[0].message).toMatch(/^its config is refused: .*column/i);
  });

  it("takes the same Grid at three columns", () => {
    expect(checkPhiPagePresetLayout(page({ nodes: [
      layout(5, 2, "grid", { padding: 0, columns: { compact: 1, medium: 2, wide: 3 } }),
    ] }))).toEqual([]);
  });

  it("does not parse a Layout type that has no parser", () => {
    expect(checkPhiPagePresetLayout(page({ nodes: [
      layout(5, 2, "unknown-layout", { columns: { wide: 5 } }),
    ] }))).toEqual([]);
  });
});
