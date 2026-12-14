import { readFile } from "node:fs/promises";
import path from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../styles/shell.css", () => ({}));

import { PHI_SHELL_MAIN_CONTENT_ID, PhiCmsShell, PhiShellSkipLink } from "./phi-cms-shell";

/*
 * The skip link (SHELL.md "Skip link", WCAG 2.4.1): a link to the Shell's `<main>`, which has the id it
 * names and takes the focus it hands on, out of sight until it has focus itself.
 */
describe("the skip link", () => {
  it("leads to the Shell's main, which can take focus", () => {
    const link = renderToStaticMarkup(createElement(PhiShellSkipLink, { label: "Zum Inhalt" }));
    expect(link).toBe(`<a class="phi-skip-link" href="#${PHI_SHELL_MAIN_CONTENT_ID}">Zum Inhalt</a>`);
    for (const siderLeft of [undefined, createElement("aside", null, "Menu")]) {
      for (const siderLeftFullHeight of [false, true]) {
        const shell = renderToStaticMarkup(createElement(PhiCmsShell, { content: "Page", siderLeft, siderLeftFullHeight }));
        expect(shell).toContain(`<main id="${PHI_SHELL_MAIN_CONTENT_ID}" tabindex="-1"`);
      }
    }
  });

  it("stays out of sight until it has focus", async () => {
    const css = await readFile(path.join(__dirname, "../../styles/shell.css"), "utf8");
    const hidden = /\.phi-skip-link:not\(:focus\) \{([^}]*)\}/u.exec(css)?.[1] ?? "";
    expect(hidden).toContain("clip-path: inset(50%)");
    expect(/\.phi-skip-link \{([^}]*)\}/u.exec(css)?.[1]).toContain("position: absolute");
  });
});

describe("the phone Search Box row", () => {
  it("stays a row inside a Region, whose direct children the Shell lays out as columns", async () => {
    const css = await readFile(path.join(__dirname, "../../styles/shell.css"), "utf8");
    expect(css).toMatch(/\.phi-shell-region > \*/u);
    const rule = /\.phi-shell-region > \.phi-search-box__row \{([^}]*)\}/u.exec(css)?.[1] ?? "";
    expect(rule).toContain("flex-direction: row");
  });
});

describe("the phone menu button's slot", () => {
  it("hugs the button in every frame around it, not only the slot child", async () => {
    const css = await readFile(path.join(__dirname, "../../styles/shell.css"), "utf8");
    expect(css).toMatch(
      /\.phi-layout div:has\(\.phi-header-nav--phone-button\):not\(:has\(\.phi-layout\)\)\s*\{\s*min-width: var\(--phi-control-height\) !important;/u,
    );
  });
});
