import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../../components/runtime/runtime-signal-bus", () => ({ usePhiSignalListener: () => undefined }));

import { PhiPageTitleWidgetClient } from "./client";

/*
 * The Page title Widget shows the title and is no heading: the page frame's `h1` says the same words
 * (CMS.md, "The page's heading"), so the Widget is hidden from a screen reader.
 */
describe("the Page title Widget", () => {
  it("shows the title at the heading scale's first step, as no heading", () => {
    const html = renderToStaticMarkup(<PhiPageTitleWidgetClient initialTitle="Pricing" display="heading" />);
    expect(html).not.toMatch(/<h\d/u);
    expect(html).toMatch(/^<div aria-hidden="true"[^>]* class="phi-typography phi-typography--heading-1">Pricing<\/div>$/u);
  });

  it("shows a caption, as no heading", () => {
    const html = renderToStaticMarkup(<PhiPageTitleWidgetClient initialTitle="Pricing" display="label" />);
    expect(html).not.toMatch(/<h\d/u);
    expect(html).toMatch(/^<div aria-hidden="true"[^>]*>Pricing<\/div>$/u);
  });
});
