// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiEditorInertWidget } from "./client";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(cleanup);

describe("a drawn Widget in the workspace's canvas", () => {
  it("makes the box that frames it inert, without an element around the Widget", () => {
    const view = render(
      <div data-frame="">
        <PhiEditorInertWidget fallback="named"><button type="button">Go</button></PhiEditorInertWidget>
      </div>,
    );
    const frame = view.container.querySelector<HTMLElement>("[data-frame]")!;
    expect(frame.inert).toBe(true);
    expect(frame.querySelector("button")!.parentElement).toBe(frame);
  });

  it("names a Widget that fails to draw in the browser", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    function Broken(): never {
      throw new Error("no context");
    }
    const view = render(<PhiEditorInertWidget fallback="named"><Broken /></PhiEditorInertWidget>);
    expect(view.container.textContent).toBe("named");
    error.mockRestore();
  });
});
