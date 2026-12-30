// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { PhiButtonControl } from "./phi-button-control";
import { PhiHoverText } from "./phi-hover-text";
import { PhiTruncatedHoverText } from "./phi-truncated-hover-text";

vi.mock("../root/phi-config-provider", () => ({ usePhiConfig: () => ({ token: {} }) }));

afterEach(cleanup);

// The Tooltip is a chunk of its own; loaded before, it is there with the first render.
beforeAll(async () => {
  await import("antd/es/tooltip");
}, 30_000);

/** Points at the element and hands back the box of its hover text, where the pointer would meet it. */
async function hoverTextOf(element: ReactElement, selector: string) {
  const { container } = render(element);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  const target = container.querySelector(selector)!;
  fireEvent.pointerEnter(target);
  fireEvent.mouseEnter(target);
  const box = await waitFor(() => {
    const found = document.querySelector<HTMLElement>(".ant-tooltip");
    if (!found) throw new Error("no hover text yet");
    return found;
  }, { timeout: 3000 });
  return { box, target };
}

/*
 * The hover text of a row's icon button lies over the same button of the row before. A press there has to
 * reach that button, not the one the text belongs to.
 */
describe("a hover text lets the pointer through", () => {
  it("of an icon button, which keeps its spoken name", async () => {
    const { box, target } = await hoverTextOf(
      <PhiButtonControl ariaLabel="Delete" tooltip="Delete" icon={<i />} onClick={() => {}} />,
      "button",
    );
    expect(box.style.pointerEvents).toBe("none");
    expect(box.textContent).toContain("Delete");
    expect(target.getAttribute("aria-label")).toBe("Delete");
  });

  it("of any other Control", async () => {
    const { box } = await hoverTextOf(
      <PhiHoverText title="Words"><span id="target">x</span></PhiHoverText>,
      "#target",
    );
    expect(box.style.pointerEvents).toBe("none");
  });

  it("of a text cut short", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(50);
    const { box } = await hoverTextOf(
      <PhiTruncatedHoverText title="A long text"><span id="target">A long…</span></PhiTruncatedHoverText>,
      "#target",
    );
    expect(box.style.pointerEvents).toBe("none");
    vi.restoreAllMocks();
  });
});
