// @vitest-environment happy-dom

import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { PhiSurfaceTone } from "./phi-surface-tone";

const page = vi.hoisted(() => ({ mode: "light" as "light" | "dark" }));

vi.mock("../root/phi-theme-tone-source", () => ({
  usePhiThemeToneSource: () => ({ pageMode: page.mode }),
}));
vi.mock("../root/phi-config-provider", () => ({
  usePhiConfig: () => ({ mode: page.mode }),
}));
vi.mock("./phi-surface-tone-scope", () => ({
  PhiSurfaceToneScope: ({ children }: { children: ReactNode }) => children,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("a toned Surface across a mode switch", () => {
  it("keeps its content mounted, with what the reader typed", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const render = () => act(async () => {
      root.render(<PhiSurfaceTone tone="dark"><input defaultValue="" /></PhiSurfaceTone>);
    });

    await render();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const input = container.querySelector("input")!;
    input.value = "typed";

    for (const mode of ["dark", "light"] as const) {
      page.mode = mode;
      await render();
      expect(container.querySelector("input")).toBe(input);
    }
    act(() => root.unmount());
  });
});
