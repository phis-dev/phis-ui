// @vitest-environment happy-dom
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { isPhiBoxNearViewport, usePhiNearViewport } from "./use-phi-near-viewport";

const box = (top: number, height = 100) => ({ top, bottom: top + height, width: 300, height });

describe("isPhiBoxNearViewport", () => {
  it("counts a box in view and one within a viewport height below or above", () => {
    expect(isPhiBoxNearViewport(box(0), 800)).toBe(true);
    expect(isPhiBoxNearViewport(box(1500), 800)).toBe(true);
    expect(isPhiBoxNearViewport(box(-850), 800)).toBe(true);
  });

  it("does not count a box further away or one without a size", () => {
    expect(isPhiBoxNearViewport(box(1700), 800)).toBe(false);
    expect(isPhiBoxNearViewport(box(-1000), 800)).toBe(false);
    expect(isPhiBoxNearViewport({ top: 0, bottom: 0, width: 0, height: 0 }, 800)).toBe(false);
  });
});

function Probe() {
  const { ref, near } = usePhiNearViewport<HTMLDivElement>();
  return <div ref={ref} data-near={String(near)} />;
}

describe("usePhiNearViewport", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubRect(top: number) {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ ...box(top), left: 0, right: 300, x: 0, y: top, toJSON: () => ({}) });
  }

  it("is near at once for a box in the viewport", () => {
    stubRect(10);
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
    const { container } = render(<Probe />);
    expect(container.firstElementChild?.getAttribute("data-near")).toBe("true");
  });

  it("waits for the observer for a distant box, then stays near", () => {
    stubRect(5000);
    let callback: IntersectionObserverCallback = () => {};
    let options: IntersectionObserverInit | undefined;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(cb: IntersectionObserverCallback, init?: IntersectionObserverInit) { callback = cb; options = init; }
      observe() {}
      disconnect() {}
    });
    const { container } = render(<Probe />);
    expect(container.firstElementChild?.getAttribute("data-near")).toBe("false");
    expect(options?.rootMargin).toBe("100% 0px 100% 0px");
    act(() => callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(container.firstElementChild?.getAttribute("data-near")).toBe("true");
  });

  /*
   * A streamed page arrives in a hidden `<div>`: measured before it is moved into place the box has no
   * size. The observer's first report, which it gives for every box it starts watching, makes a box that
   * stands in view by then near -- nothing has to scroll.
   */
  it("is near from the observer's first report for a box that had no size when measured", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) });
    let callback: IntersectionObserverCallback = () => {};
    const observed: Element[] = [];
    vi.stubGlobal("IntersectionObserver", class {
      constructor(cb: IntersectionObserverCallback) { callback = cb; }
      observe(target: Element) { observed.push(target); }
      disconnect() {}
    });
    const { container } = render(<Probe />);
    expect(container.firstElementChild?.getAttribute("data-near")).toBe("false");
    expect(observed).toEqual([container.firstElementChild]);
    act(() => callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(container.firstElementChild?.getAttribute("data-near")).toBe("true");
  });

  it("is near where there is no IntersectionObserver", () => {
    stubRect(5000);
    vi.stubGlobal("IntersectionObserver", undefined);
    const { container } = render(<Probe />);
    expect(container.firstElementChild?.getAttribute("data-near")).toBe("true");
  });
});
