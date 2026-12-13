import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PhiLightboxImageControl, PhiLightboxImageGroupControl } from "./phi-lightbox-image-control";

/*
 * Server render stops at the Suspense fallback: the plain picture, drawn from `src` alone. That is also
 * the proof that `previewSrc` (the original) is not fetched before the view opens.
 */
describe("the lightbox image", () => {
  const image = (extra: object = {}) =>
    createElement(PhiLightboxImageControl, { src: "/a?variant=0", alt: "a.png", ...extra });

  it("draws only src until opened, with or without previewSrc", () => {
    const markup = renderToStaticMarkup(image({ previewSrc: "/a" }));
    expect(markup).toContain('src="/a?variant=0"');
    expect(markup).not.toContain('src="/a"');
  });

  it("renders the pictures of a group", () => {
    const markup = renderToStaticMarkup(createElement(PhiLightboxImageGroupControl, null, image(), image({ src: "/b", alt: "b.png" })));
    expect(markup).toContain('alt="a.png"');
    expect(markup).toContain('alt="b.png"');
  });
});

/*
 * The primitive itself, rendered directly: a picture that fills its box gives Ant Design's wrapper the box's size, not
 * the original's pixels, which in a smaller box showed the top-left corner (owner, 2026-12-13).
 */
describe("the lightbox primitive's frame", () => {
  it("fills the box where the picture fills it, and keeps the pixel size otherwise", async () => {
    const { PhiLightboxImageControlAdapter } = await import("./phi-lightbox-image-control-adapter");
    const filled = renderToStaticMarkup(createElement(PhiLightboxImageControlAdapter, {
      src: "/a", alt: "a.png", width: 1600, height: 1045, fill: true, style: { width: "100%", height: "100%", objectFit: "contain" },
    }));
    expect(filled).not.toMatch(/width:\s*1600px/);
    expect(filled).toMatch(/width:\s*100%/);
    const sized = renderToStaticMarkup(createElement(PhiLightboxImageControlAdapter, { src: "/a", alt: "a.png", width: 120, height: 80 }));
    expect(sized).toMatch(/width:\s*120px/);
  });
});
