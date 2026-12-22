// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { PhiSequenceViewport } from "./phi-sequence-viewport";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const items = ["a", "b", "c", "d", "e"].map((name) => <span key={name}>{name}</span>);

function leavingAfterStep(reducedMotion: boolean) {
  vi.stubGlobal("matchMedia", () => ({
    matches: reducedMotion,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  const container = document.createElement("div");
  const root = createRoot(container);
  const render = (activeIndex: number) => act(() => {
    root.render(
      <PhiSequenceViewport
        items={items}
        activeIndex={activeIndex}
        visibleCount={3}
        transition="fade"
        durationMs={300}
      />,
    );
  });
  render(0);
  render(2);
  const count = container.querySelectorAll("[data-phi-sequence-leaving]").length;
  act(() => root.unmount());
  return count;
}

describe("what a fade leaves behind", () => {
  it("keeps a copy of a moved item while it fades", () => {
    expect(leavingAfterStep(false)).toBeGreaterThan(0);
  });

  it("keeps none under reduced motion, where no transition would end to let it go", () => {
    expect(leavingAfterStep(true)).toBe(0);
  });
});
