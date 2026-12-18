import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PhiGridLayout } from "./phi-grid-layout-client";

const render = (props: Record<string, unknown>) =>
  renderToStaticMarkup(createElement(PhiGridLayout, { layoutKind: "grid", slots: [createElement("span", { key: "a" }, "a")], renderMode: "live", ...props }));

describe("a Grid's rows and its height", () => {
  it("stacks its rows at the top while it is as tall as its content", () => {
    expect(render({})).toContain("align-content:start");
  });

  it("shares the height it fills among its rows, so a child anchored to a row's end has room", () => {
    expect(render({ height: "fill" })).toContain("align-content:stretch");
  });
});
