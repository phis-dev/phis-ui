import { describe, expect, it } from "vitest";

import { sanitizePhiHtmlWidgetMarkup } from "./html-content";

/* The page's `h1` is the page frame's: a stored `<h1>` is read as the `h2` it now is, its words kept. */
describe("an HTML Widget's headings", () => {
  it("reads a stored h1 as an h2 and keeps h2 and h3", () => {
    expect(sanitizePhiHtmlWidgetMarkup('<h1 style="text-align:center">Title</h1><h2>Two</h2><h3>Three</h3>'))
      .toBe('<h2 style="text-align:center">Title</h2><h2>Two</h2><h3>Three</h3>');
  });
});
