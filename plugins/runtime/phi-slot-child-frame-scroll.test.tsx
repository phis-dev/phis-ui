// @vitest-environment happy-dom
import { cleanup, renderHook } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiSlotChildFrameView } from "./phi-slot-child-frame-view";
import { capPhiSlotMinimum } from "./slot-size-policy";
import { usePhiSlotChildScrollFit } from "./use-phi-slot-child-scroll-fit";

const frame = (config: Record<string, unknown>, kind: "widget" | "layout" = "widget") => {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(
    <PhiSlotChildFrameView kind={kind} config={config}><img alt="" /></PhiSlotChildFrameView>,
  );
  return host.firstElementChild as HTMLElement;
};
const minimumOf = (element: HTMLElement) => element.style.getPropertyValue("--phi-slot-content-min-width");

afterEach(cleanup);

describe("a block that states a minimum width", () => {
  it("has a frame that scrolls, the minimum held for its content", () => {
    const element = frame({ minSize: { width: 720 } });
    expect(element.getAttribute("data-phi-slot-scroll")).toBe("true");
    expect(element.style.minWidth).toBe("0");
    expect(minimumOf(element)).toBe("720px");
    expect(element.children).toHaveLength(1);
  });

  it("does the same per profile, leaving none of the minimum on the frame", () => {
    const element = frame({ minSize: { width: { compact: 720, medium: 0 }, height: { compact: 20, wide: 40 } } });
    expect(element.getAttribute("data-phi-slot-scroll")).toBe("true");
    expect(element.getAttribute("data-phi-block-profiled")).toBe("min-height");
    expect(minimumOf(element)).toBe("720px");
    expect(element.style.getPropertyValue("--phi-slot-content-min-width-medium")).toBe("0px");
    expect(element.style.getPropertyValue("--phi-block-min-width")).toBe("");
  });

  it("asks its slot for no more than the slot has", () => {
    expect(capPhiSlotMinimum("720px")).toBe("min(100%, 720px)");
    expect(capPhiSlotMinimum("0px")).toBe("0px");
    expect(capPhiSlotMinimum("min-content")).toBe("min-content");
    expect(capPhiSlotMinimum(undefined)).toBeUndefined();
  });

  it("leaves a Layout's frame in the Builder as it was, and scrolls a Widget's", () => {
    const config = { renderMode: "editor", minSize: { width: 720 } };
    const layout = frame(config, "layout");
    expect(layout.hasAttribute("data-phi-slot-scroll")).toBe(false);
    expect(layout.style.minWidth).toBe("720px");
    expect(frame(config).getAttribute("data-phi-slot-scroll")).toBe("true");
  });
});

describe("a block without a minimum width", () => {
  it.each([
    ["none", {}, undefined],
    ["zero", { minSize: { width: 0 } }, "0px"],
  ])("renders as before with %s", (_name, config, minWidth) => {
    const element = frame(config);
    expect(element.hasAttribute("data-phi-slot-scroll")).toBe(false);
    expect(element.getAttribute("style")).not.toContain("--phi-slot-content");
    expect(element.style.minWidth).toBe(minWidth ?? "0");
  });
});

describe("usePhiSlotChildScrollFit", () => {
  it("says that the content fits, and takes it back when it does not", () => {
    let measure = () => {};
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback: () => void) { measure = callback; }
      observe() {}
      disconnect() {}
    });
    const element = document.createElement("div");
    element.setAttribute("data-phi-slot-scroll", "true");
    let content = 300;
    Object.defineProperties(element, { clientWidth: { get: () => 350 }, scrollWidth: { get: () => Math.max(content, 350) } });

    renderHook(() => usePhiSlotChildScrollFit(element));
    expect(element.hasAttribute("data-phi-slot-fits")).toBe(true);
    content = 720;
    measure();
    expect(element.hasAttribute("data-phi-slot-fits")).toBe(false);
    vi.unstubAllGlobals();
  });
});
