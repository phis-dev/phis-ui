// @vitest-environment happy-dom
import { act, render } from "@testing-library/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiImageControl } from "./phi-image-control";

vi.mock("../root/phi-config-provider", () => ({
  usePhiConfig: () => ({ token: { colorBgMask: "rgba(0, 0, 0, 0.45)" } }),
}));

const presentation = { kind: "original", url: "/picture.png", fit: "cover", objectPosition: undefined, width: 960, height: 640, focalRect: null, variantSpec: null } as never;

function picture(source: "asset" | "url", extra: { preload?: boolean; loading?: "eager" | "lazy" } = {}) {
  return createElement(PhiImageControl, { presentation, source, alt: "A picture", ...extra });
}

function stubBox(top: number, width = 960, height = 640) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    top, bottom: top + height, left: 0, right: width, width, height, x: 0, y: top, toJSON: () => ({}),
  });
}

/** An observer that only records: what it would report is handed in by the test. */
function stubObserver() {
  const observer = { callback: (() => {}) as IntersectionObserverCallback, observed: 0 };
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: IntersectionObserverCallback) { observer.callback = callback; }
    observe() { observer.observed += 1; }
    disconnect() {}
  });
  return observer;
}

const loadingOf = (container: HTMLElement) => container.querySelector("img")?.getAttribute("loading");

/*
 * A streamed page arrives in a hidden `<div>` and is moved into place, and a browser that met a lazy
 * picture there may not look at it again before a scroll. A picture measured in view turns eager, which
 * starts the load without one.
 */
describe("when the picture loads", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("is lazy in the server's markup, so both renders agree", () => {
    expect(renderToStaticMarkup(picture("url"))).toContain('loading="lazy"');
    expect(renderToStaticMarkup(picture("asset"))).toContain('loading="lazy"');
  });

  it("turns eager at once where it already stands in the viewport, without a scroll", () => {
    stubBox(80);
    stubObserver();
    for (const source of ["url", "asset"] as const) {
      const { container, unmount } = render(picture(source));
      expect(loadingOf(container)).toBe("eager");
      unmount();
    }
  });

  it("turns eager on the observer's first report where the first measure found no box yet", () => {
    stubBox(0, 0, 0);
    const observer = stubObserver();
    const { container } = render(picture("asset"));
    expect(loadingOf(container)).toBe("lazy");
    expect(observer.observed).toBe(1);
    // The report an observer gives for every box it starts watching, here one the viewport holds.
    act(() => observer.callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(loadingOf(container)).toBe("eager");
  });

  it("stays lazy far below the viewport until the observer reaches it", () => {
    stubBox(5000);
    const observer = stubObserver();
    const { container } = render(picture("url"));
    expect(loadingOf(container)).toBe("lazy");
    act(() => observer.callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(loadingOf(container)).toBe("eager");
  });

  it("keeps what the caller said, and leaves a preloaded picture to `next/image`", () => {
    stubBox(80);
    stubObserver();
    expect(loadingOf(render(picture("url", { loading: "lazy" })).container)).toBe("lazy");
    expect(loadingOf(render(picture("asset", { preload: true })).container)).not.toBe("lazy");
  });
});
