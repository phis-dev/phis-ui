import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../../components/controls/phi-menu-control", () => ({
  PhiMenuControl: () => createElement("ul", { role: "menu" }),
}));
vi.mock("../../../../../components/runtime/use-phi-pathname", () => ({ usePhiPathname: () => "/en/app" }));
vi.mock("../../../../../components/runtime/runtime-signal-identity", () => ({ usePhiSignalEmitter: () => () => undefined }));
const sider = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("../../../../../components/regions/presets/clients/sider-context", () => ({ usePhiSiderContext: () => sider.value }));
vi.mock("../brand/client", () => ({
  PhiBrandWidgetClient: ({ config, interactive }: { config: { mode: string }; interactive?: boolean }) =>
    createElement("span", { "data-brand": config.mode, "data-interactive": String(interactive) }),
}));
vi.mock("../../../../../components/root/phi-config-provider", () => ({
  usePhiConfig: () => ({ fonts: {}, token: { fontSize: 13, fontSizeSM: 11, fontSizeLG: 15, fontFamily: "sans-serif" } }),
}));

import { PHI_SIDEBAR_NAVIGATION_WIDGET_DEFINITION } from "./config";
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

describe("the sidebar navigation brand option", () => {
  const parse = PHI_SIDEBAR_NAVIGATION_WIDGET_DEFINITION.parseConfig;
  const named = { navigationLabel: "Nav" };

  function draw(config: object) {
    return renderToStaticMarkup(createElement(PhiSidebarNavigationWidgetClient, {
      ...(props as object),
      ...named,
      config,
    } as never));
  }

  it("is off unless it is stated", () => {
    expect(parse({}).brand).toBe("none");
    expect(parse({ brand: "logo" }).brand).toBe("logo");
    expect(parse({ brand: "wordmark" }).brand).toBe("wordmark");
    expect(parse({ brand: "lockup" }).brand).toBe("lockup");
  });

  it("refuses a value of the wrong kind", () => {
    expect(() => parse({ brand: true })).toThrow();
    expect(() => parse({ brand: "banner" })).toThrow();
  });

  it("draws nothing extra while it is off", () => {
    sider.value = null;
    expect(draw({ brand: "none" })).not.toContain("data-brand");
    expect(draw({})).not.toContain("data-brand");
  });

  it("draws the Brand in a row of its own where the Sider has no collapse bar", () => {
    sider.value = null;
    expect(draw({ brand: "logo" })).toContain('data-brand="logo"');
  });

  it("waits for the collapse bar to mount instead of drawing in place first", () => {
    sider.value = { collapsed: false, collapseBarStart: null };
    expect(draw({ brand: "logo" })).not.toContain("data-brand");
  });

  it("draws no Brand while the Sider is collapsed", () => {
    sider.value = { collapsed: true, collapseBarStart: undefined };
    expect(draw({ brand: "logo" })).not.toContain("data-brand");
  });

  it("shows the Brand in the Builder's preview without leading anywhere", () => {
    sider.value = null;
    const markup = renderToStaticMarkup(createElement(PhiSidebarNavigationWidgetPreviewClient, {
      ...(props as object),
      config: { brand: "lockup" },
    } as never));
    expect(markup).toContain('data-brand="lockup"');
    expect(markup).toContain('data-interactive="false"');
  });
});
