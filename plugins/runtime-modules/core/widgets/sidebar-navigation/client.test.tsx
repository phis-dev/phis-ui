import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../../components/controls/phi-menu-control", () => ({
  PhiMenuControl: () => createElement("ul", { role: "menu" }),
}));
vi.mock("../../../../../components/runtime/use-phi-pathname", () => ({ usePhiPathname: () => "/en/app" }));
vi.mock("../../../../../components/runtime/runtime-signal-identity", () => ({ usePhiSignalEmitter: () => () => undefined }));
vi.mock("../../../../../components/regions/presets/clients/sider-context", () => ({ usePhiSiderContext: () => null }));
vi.mock("../../../../../components/root/phi-config-provider", () => ({
  usePhiConfig: () => ({ fonts: {}, token: { fontSize: 13, fontSizeSM: 11, fontSizeLG: 15, fontFamily: "sans-serif" } }),
}));

import { PhiSidebarNavigationWidgetClient, PhiSidebarNavigationWidgetPreviewClient } from "./client";

const props = {
  config: {},
  runtime: {
    site: { availableLocales: [{ code: "en" }] },
    locale: { current: "en" },
    area: "app",
  },
  items: [{ key: "home", label: "Home", href: "/app" }],
} as never;

/*
 * The sidebar menu is the Site's navigation: it stands in a `<nav>` landmark named in the reader's
 * language (`server.tsx` translates it). The Builder's preview of it is no navigation and stands in none.
 */
describe("the sidebar navigation landmark", () => {
  it("puts the menu in a named nav", () => {
    const markup = renderToStaticMarkup(createElement(PhiSidebarNavigationWidgetClient, {
      ...(props as object),
      navigationLabel: "Seitennavigation",
    } as never));
    expect(markup).toMatch(/^<nav aria-label="Seitennavigation"[^>]*><ul role="menu"><\/ul><\/nav>$/u);
  });

  it("draws the Builder's preview without one", () => {
    const markup = renderToStaticMarkup(createElement(PhiSidebarNavigationWidgetPreviewClient, props));
    expect(markup).not.toContain("<nav");
  });
});
