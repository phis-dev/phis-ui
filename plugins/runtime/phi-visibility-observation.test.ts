// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { observePhiVisibility } from "./phi-visibility-observation";

/**
 * An IntersectionObserver as the specification reports: on the first look after `observe`, and after that
 * only when the threshold index or `isIntersecting` changes.
 */
class FakeIntersectionObserver {
  static current: FakeIntersectionObserver;
  private last: string | null = null;
  observing = false;

  constructor(private readonly callback: (entries: IntersectionObserverEntry[]) => void) {
    FakeIntersectionObserver.current = this;
  }
  observe() {
    this.observing = true;
    this.last = null;
  }
  unobserve() {
    this.observing = false;
  }
  disconnect() {
    this.observing = false;
  }
  render(top: number, height: number) {
    if (!this.observing) {
      return;
    }
    const bottom = top + height;
    const rootBottom = window.innerHeight - 30;
    const isIntersecting = top <= rootBottom && bottom >= 0;
    const ratio = height === 0 ? 1 : Math.max(0, Math.min(bottom, rootBottom) - Math.max(top, 0)) / height;
    const state = `${isIntersecting}:${ratio >= 1}`;
    if (state === this.last) {
      return;
    }
    this.last = state;
    this.callback([{ isIntersecting, boundingClientRect: { top, bottom, height } } as IntersectionObserverEntry]);
  }
}

let resize: () => void = () => {};
let resizeObserving = false;

class FakeResizeObserver {
  constructor(callback: () => void) {
    resize = () => {
      if (resizeObserving) {
        callback();
      }
    };
  }
  observe() {
    resizeObserving = true;
  }
  disconnect() {
    resizeObserving = false;
  }
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
});
afterEach(() => vi.unstubAllGlobals());

function observe(once: boolean) {
  const onVisible = vi.fn();
  const onHidden = vi.fn();
  observePhiVisibility(document.createElement("div"), { once, onVisible, onHidden });
  return { onVisible, onHidden, io: FakeIntersectionObserver.current };
}

describe("observePhiVisibility", () => {
  it("reports a target that starts without height and grows in full view", () => {
    const { onVisible, io } = observe(true);

    io.render(100, 0);
    expect(onVisible).not.toHaveBeenCalled();

    resize();
    io.render(100, 200);

    expect(onVisible).toHaveBeenCalledTimes(1);
    expect(io.observing).toBe(false);
    expect(resizeObserving).toBe(false);
  });

  it("waits for a target that grows below the viewport until it is scrolled into view", () => {
    const { onVisible, io } = observe(true);

    io.render(5000, 0);
    resize();
    io.render(5000, 200);
    expect(onVisible).not.toHaveBeenCalled();

    io.render(100, 200);
    expect(onVisible).toHaveBeenCalledTimes(1);
  });

  it("does not report a visible target again because its size changes", () => {
    const { onVisible, onHidden, io } = observe(false);

    io.render(100, 200);
    resize();
    io.render(100, 300);
    expect(onVisible).toHaveBeenCalledTimes(1);

    io.render(5000, 300);
    expect(onHidden).toHaveBeenCalledTimes(1);
  });
});
