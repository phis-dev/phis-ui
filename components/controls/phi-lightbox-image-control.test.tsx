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
