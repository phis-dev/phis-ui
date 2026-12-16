// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../root/phi-config-provider", () => ({
  usePhiConfig: () => ({ mode: "light", token: { paddingXS: 4, colorBgElevated: "#fff", colorBgContainer: "#fff", colorBgSpotlight: "#000", colorTextLightSolid: "#fff", colorText: "#000", colorTextSecondary: "#555" } }),
}));
vi.mock("../../runtime/renderable-block-runtime", () => ({
  createPhiRenderableBlockReceiver: () => ({}),
  usePhiRenderableBlockRuntime: () => ({ state: {} }),
}));
vi.mock("../../runtime/runtime-visual-anchors", () => ({ usePhiVisualAnchor: () => () => undefined }));
vi.mock("../../runtime/use-phi-pathname", () => ({ usePhiPathname: () => "/en/app" }));
vi.mock("../../shell/use-phi-shell-sticky-top", () => ({ usePhiShellStickyTop: () => undefined }));
vi.mock("../../shell/use-phi-shell-sticky-bottom", () => ({ usePhiShellStickyBottom: () => undefined }));
vi.mock("../../shell/use-phi-shell-header-bands", () => ({ usePhiShellHeaderBands: () => undefined }));
vi.mock("./use-phi-region-reveal", () => ({ usePhiRegionRevealed: () => null, usePhiShellHeaderTopRoom: () => undefined }));
vi.mock("../../cms/clients/phi-background-motion-layer-lazy", () => ({ PhiBackgroundMotionLayer: () => null }));
vi.mock("../../root/phi-root-live-theme-provider", () => ({ usePhiSiteWordmarkText: () => "Site" }));
// The Brand Widget's Client is found through the Render Client manifest, which a test does not mount.
vi.mock("../../runtime/runtime-module-render-client-manifest", () => ({
  PhiRuntimeModuleRenderClientHost: ({ componentProps }: { componentProps: { config: { mode: string }; interactive?: boolean; home?: { href: string } } }) => (
    <a data-testid="brand" data-brand={componentProps.config.mode} data-interactive={String(componentProps.interactive)} href={componentProps.home?.href}>brand</a>
  ),
}));

import { PhiCmsFlags } from "../../../constants/phi-cms";
import { PhiCmsRegionContainerClient } from "./cms-region-container-client";
import type { PhiSiderCollapseBarBrandData } from "./sider-collapse-bar-brand";

afterEach(cleanup);

const brand = { mode: "lockup", inset: "base", home: { href: "/en", newTab: false, external: false }, logoAlt: "Logo" } as const;
const runtime = { siteKey: "s", publicUrl: null, defaultLang: "en", area: "app", pageKey: null };

function sider(props: { collapseBarBrand?: PhiSiderCollapseBarBrandData; flags?: number; previewMode?: boolean; regionKey?: "sider_left" | "sider_right" } = {}) {
  const { flags = PhiCmsFlags.Sticky | PhiCmsFlags.FullHeight | PhiCmsFlags.Collapsible, regionKey = "sider_left", ...rest } = props;
  return render(
    <PhiCmsRegionContainerClient
      regionKey={regionKey}
      config={{ flags }}
      runtime={runtime}
      routeScope="area"
      {...rest}
    >
      <span>content</span>
    </PhiCmsRegionContainerClient>,
  );
}

describe("the Sider's collapse bar Brand", () => {
  it("is not drawn unless the Region states one", () => {
    sider();
    expect(screen.queryByTestId("brand")).toBeNull();
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toBeTruthy();
  });

  it("is drawn at the bar's start, before the collapse button", () => {
    const { container } = sider({ collapseBarBrand: brand });
    const shown = screen.getByTestId("brand");
    expect(shown.getAttribute("data-brand")).toBe("lockup");
    expect(shown.getAttribute("data-interactive")).toBe("true");
    const bar = container.querySelector(".phi-sider-collapse-bar");
    expect(bar?.querySelector(".phi-sider-collapse-bar-start")?.contains(shown)).toBe(true);
    const button = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(bar?.contains(button)).toBe(true);
    expect(shown.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("is drawn on the right Sider too", () => {
    sider({ collapseBarBrand: brand, regionKey: "sider_right" });
    expect(screen.getByTestId("brand")).toBeTruthy();
  });

  it("leads nowhere on the Builder's canvas", () => {
    sider({ collapseBarBrand: brand, previewMode: true });
    expect(screen.getByTestId("brand").getAttribute("data-interactive")).toBe("false");
  });

  it("is unmounted while the Sider is collapsed, and the button stays", () => {
    sider({ collapseBarBrand: brand });
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    });
    expect(screen.queryByTestId("brand")).toBeNull();
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeTruthy();
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    });
    expect(screen.getByTestId("brand")).toBeTruthy();
  });

  it("stands the Brand at the stated distance from the start edge, the bar keeping no start padding of its own", () => {
    const { container } = sider({ collapseBarBrand: { ...brand, inset: "xl" } });
    const start = container.querySelector<HTMLElement>(".phi-sider-collapse-bar-start");
    expect(start?.style.paddingInlineStart).toContain("xl");
    const bar = container.querySelector<HTMLElement>(".phi-sider-collapse-bar");
    expect(bar?.style.paddingInlineStart).toBe("0");
  });

  it("keeps the bar in a phone's drawer by the class `styles/shell.css` finds it by", () => {
    const { container } = sider({ collapseBarBrand: brand });
    expect(container.querySelector(".phi-sider-collapse-bar:has(.phi-sider-collapse-bar-start)")).not.toBeNull();
    expect(container.querySelector(".phi-sider-collapse-button")).not.toBeNull();
  });

  it("has no bar to draw it in where the Sider does not fold", () => {
    sider({ collapseBarBrand: brand, flags: PhiCmsFlags.Sticky });
    expect(screen.queryByTestId("brand")).toBeNull();
  });
});
