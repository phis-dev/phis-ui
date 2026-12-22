// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { PhiShellSiderDrawer } from "./phi-shell-sider-drawer";

vi.mock("../runtime/use-phi-pathname", () => ({ usePhiPathname: () => "/en" }));
vi.mock("../controls/phi-button-control", () => ({
  PhiButtonControl: ({ onClick }: { onClick: () => void }) => <button type="button" onClick={onClick} />,
}));
vi.mock("./phi-icon", () => ({ PhiIcon: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("the Sider drawer on a window that grows", () => {
  it("closes and unlocks the page once its button is no longer shown", () => {
    const shell = document.createElement("div");
    shell.setAttribute("data-phi-shell-layout", "true");
    const mount = document.createElement("div");
    shell.appendChild(mount);
    document.body.appendChild(shell);
    const root = createRoot(mount);
    act(() => root.render(<PhiShellSiderDrawer />));

    const button = shell.querySelector("button")!;
    act(() => button.click());
    expect(document.documentElement.style.overflow).toBe("hidden");

    // Still a phone: the drawer stays.
    act(() => { window.dispatchEvent(new Event("resize")); });
    expect(document.documentElement.style.overflow).toBe("hidden");

    button.parentElement!.style.display = "none";
    act(() => { window.dispatchEvent(new Event("resize")); });
    expect(document.documentElement.style.overflow).toBe("");
    expect(shell.hasAttribute("data-phi-sider-drawer-open")).toBe(false);

    act(() => root.unmount());
    shell.remove();
  });
});
