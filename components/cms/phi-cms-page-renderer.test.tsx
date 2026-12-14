import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./phi-cms-layout-renderer", () => ({
  PhiCmsLayoutRenderer: () => <div data-stand-in="content" />,
  PhiCmsOverlayRenderer: () => null,
}));
vi.mock("../runtime/phi-password-change-required", () => ({ PhiPasswordChangeRequired: () => null }));

import { PhiCmsPageRenderer, type PhiCmsPageRendererProps } from "./phi-cms-page-renderer";

/*
 * Every page has one `h1`, drawn here from the Page's title and seen by nobody (CMS.md, "The page's
 * heading"); a Widget shows the title where the design wants it and is no heading of its own.
 */

async function draw(title: string | null, heading?: string | null) {
  const props = {
    tree: {},
    registry: {},
    runtime: { page: { title }, viewer: { mustChangePassword: false } },
    ...(heading !== undefined ? { heading } : {}),
  } as unknown as PhiCmsPageRendererProps;
  return renderToStaticMarkup(await PhiCmsPageRenderer(props));
}

describe("the page frame's h1", () => {
  it("states the Page's title, trimmed and hidden, before the content", async () => {
    const html = await draw("  Pricing  ");
    expect(html).toMatch(/<h1 class="phi-visually-hidden">Pricing<\/h1><div data-stand-in="content">/u);
    expect(html.match(/<h1/gu)).toHaveLength(1);
  });

  it("draws none for a page without a title", async () => {
    expect(await draw(null)).not.toContain("<h1");
    expect(await draw("   ")).not.toContain("<h1");
  });

  it("states what its caller names over the title: an error page's result", async () => {
    expect(await draw("404", "Not found")).toContain('<h1 class="phi-visually-hidden">Not found</h1>');
    expect(await draw("404", null)).toContain('<h1 class="phi-visually-hidden">404</h1>');
  });
});
