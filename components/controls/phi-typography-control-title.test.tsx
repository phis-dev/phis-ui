import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PhiTypographyControl } from "./phi-typography-control";

/*
 * A title's `level` is its element, `h2` to `h6`: the page's `h1` is the page frame's. Its `size` is the
 * step of the heading scale it is drawn at; without one an element looks as the same number always has.
 */
describe("PhiTypographyControl as a title", () => {
  it("draws the element its level names, at the step of the same number", () => {
    expect(renderToStaticMarkup(<PhiTypographyControl presentation="title" level={2}>A</PhiTypographyControl>))
      .toBe('<h2 class="phi-typography phi-typography--heading-2">A</h2>');
    expect(renderToStaticMarkup(<PhiTypographyControl presentation="title" level={4}>A</PhiTypographyControl>))
      .toBe('<h4 class="phi-typography phi-typography--heading-4">A</h4>');
  });

  it("draws an h6 at the last step, and h2 where no level is given", () => {
    expect(renderToStaticMarkup(<PhiTypographyControl presentation="title" level={6}>A</PhiTypographyControl>))
      .toBe('<h6 class="phi-typography phi-typography--heading-5">A</h6>');
    expect(renderToStaticMarkup(<PhiTypographyControl presentation="title">A</PhiTypographyControl>))
      .toBe('<h2 class="phi-typography phi-typography--heading-2">A</h2>');
  });

  it("draws the step its size names, apart from the element", () => {
    expect(renderToStaticMarkup(<PhiTypographyControl presentation="title" level={2} size={1}>A</PhiTypographyControl>))
      .toBe('<h2 class="phi-typography phi-typography--heading-1">A</h2>');
    expect(renderToStaticMarkup(<PhiTypographyControl presentation="title" level={5} size={3}>A</PhiTypographyControl>))
      .toBe('<h5 class="phi-typography phi-typography--heading-3">A</h5>');
  });

  it("never draws an h1, whatever a cast lets through", () => {
    const level = 1 as unknown as 2;
    expect(renderToStaticMarkup(<PhiTypographyControl presentation="title" level={level}>A</PhiTypographyControl>))
      .toMatch(/^<h2 /u);
  });
});
