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

describe("the Sider drawer of a Shell with another drawn inside it", () => {
  function mountShell(ownHeader: boolean) {
    const shell = document.createElement("div");
    shell.setAttribute("data-phi-shell-layout", "true");
    shell.innerHTML = `
      <main><div>
        <header data-phi-region-key="header_main" data-drawn></header>
        <aside data-phi-sider-mobile="drawer" data-drawn></aside>
      </div></main>
      ${ownHeader ? '<header data-phi-region-key="header_main" data-own></header>' : ""}
      <aside data-phi-sider-mobile="drawer" data-own></aside>
    `;
    const mount = document.createElement("div");
    shell.appendChild(mount);
    document.body.appendChild(shell);
    const root = createRoot(mount);
    act(() => root.render(<PhiShellSiderDrawer />));
    return { shell, root };
  }

  it("puts its button into its own header and opens its own Sider", () => {
    const { shell, root } = mountShell(true);
    const button = shell.querySelector("button")!;
    expect(button.closest("header")?.hasAttribute("data-own")).toBe(true);

    act(() => button.click());
    expect(document.activeElement).toBe(shell.querySelector("aside[data-own]"));

    act(() => root.unmount());
    shell.remove();
  });

  it("stands at the top of a Shell without a header, not in the drawn one", () => {
    const { shell, root } = mountShell(false);
    expect(shell.querySelector("button")!.closest(".phi-shell-sider-drawer-button")!.parentElement).toBe(shell);

    act(() => root.unmount());
    shell.remove();
  });
});
