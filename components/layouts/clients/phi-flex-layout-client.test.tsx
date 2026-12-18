import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PhiFlexLayout } from "./phi-flex-layout-client";
import { PHI_GRID_LAYOUT_DEFINITION, PHI_STACK_LAYOUT_DEFINITION, PHI_FLEX_LAYOUT_DEFINITION, PHI_FLEX_VERTICAL_LAYOUT_DEFINITION } from "../layout-definitions";
import { parsePhiCmsGridLayoutConfig, parsePhiCmsStackLayoutConfig, parsePhiCmsFlexLayoutConfig, parsePhiCmsFlexVerticalLayoutConfig } from "../../../types/cms-config";
import { resolvePhiSlotSizePolicy } from "../../../plugins/runtime/slot-size-policy";
import {
  buildPhiSlotChildDataAttributes,
  resolvePhiSlotChildSizingForConfig,
} from "../../../plugins/runtime/slot-size-policy";

/*
 * What the Flex Layout gives each slot on its main axis, read from the markup it renders. A child states
 * its sizing the way a frame does: through the data attributes.
 */
function child(policy: "fill" | "rest" | "intrinsic", config: Record<string, unknown> = {}): ReactNode {
  const sizing = resolvePhiSlotChildSizingForConfig("widget", policy, config);
  return createElement("div", {
    ...buildPhiSlotChildDataAttributes(sizing.policy, {
      explicitInlineSize: sizing.explicitInlineSize,
      explicitBlockSize: sizing.explicitBlockSize,
    }),
  });
}

function slotGrows(vertical: boolean, slots: ReactNode[]) {
  const markup = renderToStaticMarkup(
    createElement(PhiFlexLayout, { layoutKind: vertical ? "verticalflex" : "flex", slots }),
  );
  // A live slot carries no class; its style starts with the flex values, and nothing else in the markup does.
  return [...markup.matchAll(/<div style="flex-grow:(\d+);/gu)].map((match) => Number(match[1]));
}

describe.each([
  ["column", true, { size: { height: 80 } }],
  ["row", false, { size: { width: 80 } }],
] as const)("the Flex %s and a child that takes the rest", (_name, vertical, mainSize) => {
  it("grows the rest child alone beside a filling child", () => {
    expect(slotGrows(vertical, [child("fill"), child("rest")])).toEqual([0, 1]);
  });

  it("shares the room among rest children", () => {
    expect(slotGrows(vertical, [child("rest"), child("rest")])).toEqual([1, 1]);
  });

  it("grows every filling child when none takes the rest", () => {
    expect(slotGrows(vertical, [child("fill"), child("fill")])).toEqual([1, 1]);
  });

  it("does not let a rest child with a stated main size take the rest", () => {
    expect(slotGrows(vertical, [child("rest", mainSize), child("fill")])).toEqual([0, 1]);
  });
});

/** Each slot's shrink and minimum width on a row, read from the style the Layout gives it. */
function rowSlotShrink(slots: ReactNode[], props: Record<string, unknown> = {}) {
  const markup = renderToStaticMarkup(createElement(PhiFlexLayout, { layoutKind: "flex", slots, ...props }));
  return [...markup.matchAll(/<div style="flex-grow:\d+;flex-shrink:(\d+);[^"]*?min-width:([^;"]+)/gu)]
    .map((match) => `${match[1]} ${match[2]}`);
}

/*
 * A row that does not wrap and a child that is its content: a long title beside a small picture. Held at
 * its content size, the title ran past a phone's edge; it gives way now, down to what its content can be,
 * which leaves a picture of a set width as it is.
 */
describe("a Flex row that does not wrap and a child that is its content", () => {
  it("lets the child give way, no further than its content", () => {
    expect(rowSlotShrink([child("intrinsic"), child("intrinsic")])).toEqual(["1 auto", "1 auto"]);
  });

  it("keeps a filling child as it was: it grows from nothing and gives way to nothing", () => {
    expect(rowSlotShrink([child("intrinsic"), child("fill")])).toEqual(["1 auto", "1 0"]);
  });

  it("keeps a child with a width of its own at that width", () => {
    expect(rowSlotShrink([child("intrinsic", { size: { width: 34 } })])).toEqual(["0 0"]);
  });

  it("moves a child to the next line of a row that wraps, rather than letting it give way", () => {
    expect(rowSlotShrink([child("intrinsic")], { wrap: true })).toEqual(["0 0"]);
  });

  it("leaves a collapsed slot as narrow as nothing", () => {
    expect(rowSlotShrink([child("intrinsic")], { initialSlotStates: ["collapsed"] })).toEqual(["0 0"]);
  });
});

describe("the Flex Vertical's height and distribution", () => {
  const policyFor = (config: Record<string, unknown>) =>
    resolvePhiSlotSizePolicy(PHI_FLEX_VERTICAL_LAYOUT_DEFINITION.slotSizePolicy, "layout", config);

  it("is as tall as its content unless it says fill", () => {
    expect(policyFor({})).toMatchObject({ inline: "fill", block: "intrinsic" });
    expect(policyFor({ height: "content" })).toMatchObject({ inline: "fill", block: "intrinsic" });
    expect(policyFor({ height: "fill" })).toMatchObject({ inline: "fill", block: "fill" });
  });

  it("reads height and distribution, defaulting to content and anchor", () => {
    expect(parsePhiCmsFlexVerticalLayoutConfig({})).toMatchObject({ height: "content", distribution: "anchor" });
    expect(parsePhiCmsFlexVerticalLayoutConfig({ height: "fill", distribution: "between" }))
      .toMatchObject({ height: "fill", distribution: "between" });
    expect(() => parsePhiCmsFlexVerticalLayoutConfig({ height: "tall" })).toThrow();
  });

  it("spreads the column's children along its height", () => {
    const render = (distribution?: "between" | "evenly") =>
      renderToStaticMarkup(createElement(PhiFlexLayout, { layoutKind: "verticalflex", slots: [child("intrinsic")], distribution }));
    expect(render()).not.toContain("justify-content:space");
    expect(render("between")).toContain("justify-content:space-between");
    expect(render("evenly")).toContain("justify-content:space-evenly");
  });
});

describe("the Flex row's height", () => {
  const policyFor = (config: Record<string, unknown>) =>
    resolvePhiSlotSizePolicy(PHI_FLEX_LAYOUT_DEFINITION.slotSizePolicy, "layout", config);

  it("is as tall as its content unless it says fill", () => {
    expect(policyFor({})).toMatchObject({ inline: "fill", block: "intrinsic" });
    expect(policyFor({ height: "fill" })).toMatchObject({ inline: "fill", block: "fill" });
  });

  it("reads height, defaulting to content", () => {
    expect(parsePhiCmsFlexLayoutConfig({})).toMatchObject({ height: "content" });
    expect(parsePhiCmsFlexLayoutConfig({ height: "fill" })).toMatchObject({ height: "fill" });
  });
});

describe.each([
  ["Grid", PHI_GRID_LAYOUT_DEFINITION, parsePhiCmsGridLayoutConfig],
  ["Stack", PHI_STACK_LAYOUT_DEFINITION, parsePhiCmsStackLayoutConfig],
] as const)("the %s's height", (_name, definition, parse) => {
  it("is as tall as its content unless it says fill", () => {
    expect(resolvePhiSlotSizePolicy(definition.slotSizePolicy, "layout", {})).toMatchObject({ inline: "fill", block: "intrinsic" });
    expect(resolvePhiSlotSizePolicy(definition.slotSizePolicy, "layout", { height: "fill" })).toMatchObject({ inline: "fill", block: "fill" });
  });

  it("reads height, defaulting to content", () => {
    expect(parse({})).toMatchObject({ height: "content" });
    expect(parse({ height: "fill" })).toMatchObject({ height: "fill" });
  });
});
