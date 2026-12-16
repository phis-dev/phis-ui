// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { act, render } from "@testing-library/react";
import { useEffect, useState, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import type { PhiSignal } from "../../../types";
import { createPhiSignalAddress, PHI_SIGNAL_VALUE_SCHEMAS } from "../../../types/signals";

const listeners: Array<(signal: PhiSignal) => void> = [];

vi.mock("../../runtime/runtime-signal-bus", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../runtime/runtime-signal-bus")>(),
  usePhiSignalListener: (listener: (signal: PhiSignal) => void) => {
    listeners.push(listener);
  },
}));

const { PhiFlexLayout } = await import("./phi-flex-layout-client");
const { PhiCmsNodeVisibilityGate } = await import("../../cms/clients/phi-cms-node-visibility-gate");
const { PhiSlotChildFrameView } = await import("../../../plugins/runtime/phi-slot-child-frame-view");

/*
 * A live Flex slot whose child draws nothing at the moment is out of the row or column, gap and all, and
 * back the moment it draws something (LAYOUTING.md, "Slots"). The rule is CSS, so what is asked here is
 * whether a slot matches the selectors `styles/layout.css` hides, read off the stylesheet itself.
 */
// Under happy-dom `import.meta.url` is not a file URL; the directory is still the file's own.
const css = readFileSync(resolve(import.meta.dirname, "../../../styles/layout.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//gu, "");
const takenOutSelectors = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)]
  .filter(([, , body]) => /display:\s*none\s*!important/u.test(body!))
  .flatMap(([, selectors]) => selectors!.split(/,\s*\n/u).map((selector) => selector.trim()))
  .filter((selector) => selector.startsWith("[data-phi-flex-slot]"));

/*
 * Each selector is one `:has()` on the slot, asked here as what it says -- the slot is a marked slot, and
 * a child of it is such a box -- because happy-dom answers `:has()` wrongly: it keeps an element's answer
 * after what is inside changes, and it reads only the first box of a relative selector that names two
 * (`> [gate] > .frame:empty` matched a frame with content in it). A browser does neither.
 */
const isTakenOut = (slot: Element) => takenOutSelectors.some((selector) => {
  const [, outer, relative] = selector.match(/^(.*?):has\((.*)\)$/u)!;
  return slot.matches(outer!) && slot.querySelector(`:scope ${relative!}`) != null;
});

const widgetAddress = createPhiSignalAddress("cms", "EQJmnt1ZBIp-_4HG");

function frame(children: ReactNode, config: Record<string, unknown> = {}, surfacePolicy?: "frame") {
  return (
    <PhiSlotChildFrameView kind="widget" surfacePolicy={surfacePolicy} config={{ renderMode: "live", ...config }}>
      {children}
    </PhiSlotChildFrameView>
  );
}

let fill: (() => void) | null = null;

/** A Widget that draws nothing until it is told to, the way a client half answers a Signal. */
function LateContent() {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    fill = () => setDrawn(true);
  }, []);
  return drawn ? <p>Offers</p> : null;
}

function conditionState(open: boolean): PhiSignal {
  return {
    originId: "test",
    scope: "page",
    channel: "condition",
    action: "change",
    valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.runtimeConditionState,
    value: { state: { open } },
    valueType: "object",
    sender: widgetAddress,
    receiver: null,
    correlationId: "test",
    timestamp: 0,
  } as unknown as PhiSignal;
}

function renderColumn(renderMode: "live" | "preview") {
  listeners.length = 0;
  const { container } = render(
    <PhiFlexLayout
      layoutKind="verticalflex"
      renderMode={renderMode}
      slots={[
        frame(<p>Products</p>),
        frame(<LateContent />),
        <PhiCmsNodeVisibilityGate
          key="gate"
          visibleWhen={{ source: "widget", widgetAddress, valuePath: "open", operator: "truthy" }}
          page={null}
          features={null}
        >
          {frame(<p>Gated</p>)}
        </PhiCmsNodeVisibilityGate>,
        frame(null, { surface: { borderSource: "theme" } }, "frame"),
      ]}
    />,
  );
  return [...container.querySelectorAll(":scope > div > div")];
}

describe("a live Flex slot whose child draws nothing", () => {
  it("has selectors to match: the rule is in the stylesheet", () => {
    expect(takenOutSelectors).toHaveLength(5);
  });

  it("is out while its frame is empty and back once the frame draws something", () => {
    const slots = renderColumn("live");
    expect(slots.map((slot) => slot.getAttribute("data-phi-flex-slot"))).toEqual(["true", "true", "true", "true"]);
    expect(isTakenOut(slots[0]!)).toBe(false);
    expect(isTakenOut(slots[1]!)).toBe(true);

    act(() => fill!());
    expect(isTakenOut(slots[1]!)).toBe(false);
  });

  it("is out while a browser condition keeps its node away and back when a Signal opens it, and out again when it closes", async () => {
    const slots = renderColumn("live");
    const gate = slots[2]!.firstElementChild!;
    expect(gate.getAttribute("data-phi-visibility-gate")).toBe("hidden");
    expect(isTakenOut(slots[2]!)).toBe(true);

    await act(async () => listeners.forEach((listener) => listener(conditionState(true))));
    expect(gate.getAttribute("data-phi-visibility-gate")).toBe("shown");
    expect((gate as HTMLElement).style.display).toBe("contents");
    expect(isTakenOut(slots[2]!)).toBe(false);

    await act(async () => listeners.forEach((listener) => listener(conditionState(false))));
    expect(gate.getAttribute("data-phi-visibility-gate")).toBe("hidden");
    expect(isTakenOut(slots[2]!)).toBe(true);
  });

  it("is out while its block is hidden, also by Signal, and back once it is shown", () => {
    const slots = renderColumn("live");
    const hiddenFrame = slots[0]!.firstElementChild as HTMLElement;
    expect(isTakenOut(slots[0]!)).toBe(false);
    hiddenFrame.setAttribute("hidden", "");
    expect(isTakenOut(slots[0]!)).toBe(true);
    hiddenFrame.removeAttribute("hidden");
    expect(isTakenOut(slots[0]!)).toBe(false);
  });

  it("takes a hidden frame out itself, except in the Builder canvas", () => {
    const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].find(([, selector]) => selector!.trim().startsWith(".phi-slot-child[hidden]"));
    expect(rule?.[2]).toMatch(/display:\s*none/u);
    expect(rule?.[1]).toContain(':not([data-phi-block-render-mode="editor"])');
    const live = document.createElement("div");
    live.className = "phi-slot-child";
    live.setAttribute("hidden", "");
    live.setAttribute("data-phi-block-render-mode", "live");
    expect(live.matches(rule![1]!.trim())).toBe(true);
    live.setAttribute("data-phi-block-render-mode", "editor");
    expect(live.matches(rule![1]!.trim())).toBe(false);
    live.setAttribute("data-phi-block-render-mode", "live");
    live.removeAttribute("hidden");
    expect(live.matches(rule![1]!.trim())).toBe(false);
  });

  it("stays where its frame paints a Surface", () => {
    const slots = renderColumn("live");
    expect(slots[3]!.firstElementChild!.getAttribute("data-phi-slot-child-surface")).toBe("true");
    expect(isTakenOut(slots[3]!)).toBe(false);
  });

  it("stays outside the live page: a Preview marks no slot", () => {
    const slots = renderColumn("preview");
    expect(slots.map((slot) => slot.hasAttribute("data-phi-flex-slot"))).toEqual([false, false, false, false]);
    expect(slots.some(isTakenOut)).toBe(false);
  });
});
