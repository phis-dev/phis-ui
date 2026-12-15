import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { PhiMultiSelectControl } from "./phi-multi-select-control";

vi.mock("../root/phi-config-provider", () => ({
  usePhiConfig: () => ({ token: { paddingXS: 8 } }),
}));

const OPTIONS = [{ value: "content", label: "content" }, { value: "form", label: "form" }];

function render(props: { label?: string; ariaLabel?: string }) {
  return renderToStaticMarkup(createElement(PhiMultiSelectControl<string>, {
    ...props,
    value: [],
    options: OPTIONS,
    onChange: () => {},
  }));
}

/*
 * A filter in a picker's header has no visible label beside it, and the placeholder is no name: the
 * field is named by `ariaLabel`, which takes precedence over a label as it does on the Select.
 */
describe("the Multi Select's accessible name", () => {
  it("is the ariaLabel where no label stands beside the field", () => {
    const markup = render({ ariaLabel: "Filter categories" });
    expect(markup).toContain('aria-label="Filter categories"');
    expect(markup).not.toContain("aria-labelledby");
  });

  it("is the visible label otherwise", () => {
    const markup = render({ label: "Categories" });
    expect(markup).toContain("aria-labelledby");
    // The only aria-label left is the arrow icon's own.
    expect(markup.match(/aria-label="[^"]*"/gu)).toEqual(['aria-label="down"']);
  });

  it("prefers the ariaLabel over the label", () => {
    const markup = render({ label: "Categories", ariaLabel: "Filter categories" });
    expect(markup).toContain('aria-label="Filter categories"');
    expect(markup).not.toContain("aria-labelledby");
  });
});

/* An empty Multi Select keeps a floor: its placeholder's width, never below a compact control. */
describe("the Multi Select's minimum width", () => {
  const renderStyled = (props: { placeholder?: string; style?: Record<string, unknown> }) => renderToStaticMarkup(
    createElement(PhiMultiSelectControl<string>, { ...props, value: [], options: OPTIONS, onChange: () => {} }),
  );

  it("floors at the compact control width, capped by its container", () => {
    expect(renderStyled({})).toContain("min-width:min(max(calc(6ch + 26px + 1.25em), 144px), 100cqw)");
  });

  it("is capped by its field's cell in a Form, which is a container of its own", () => {
    // Without it the nearest container is the Form, as wide as all its columns, and the floor overran a narrow cell.
    expect(readFileSync(path.join(__dirname, "../../styles/layout.css"), "utf8"))
      .toMatch(/\.phi-form-cell--control\[data-phi-form-field\]\s*\{\s*container-type: inline-size;/u);
  });

  it("follows a long placeholder", () => {
    expect(renderStyled({ placeholder: "Choose several categories" })).toMatch(/min-width:min\(max\(calc\(2\d(\.5)?ch/u);
  });

  it("leaves a width of its own or a minWidth alone", () => {
    expect(renderStyled({ style: { width: "100%" } })).not.toContain("min-width");
    expect(renderStyled({ style: { minWidth: 200 } })).toContain("min-width:200px");
  });
});
