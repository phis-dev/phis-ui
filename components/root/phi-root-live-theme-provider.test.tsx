// @vitest-environment happy-dom

import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { PhiThemeBlockCatalogProvider } from "./phi-theme-block-catalog-provider";
import { PhiRootLiveThemeProvider, usePhiSiteBrand } from "./phi-root-live-theme-provider";

const config = vi.hoisted(() => ({ paletteKeys: [] as string[] }));
vi.mock("./phi-config-provider", () => ({
  PhiConfigProvider: ({ children, presets }: { children: ReactNode; presets: readonly { key: string }[] }) => {
    config.paletteKeys = presets.map((preset) => preset.key);
    return children;
  },
}));
vi.mock("./phi-root-background", () => ({ PhiRootBackgroundLayer: () => null }));
vi.mock("../runtime/runtime-signal-bus", () => ({ usePhiSignalListener: () => undefined }));
vi.mock("../runtime/runtime-signal-registry", () => ({ registerPhiSignalInstance: () => () => undefined }));
vi.mock("../runtime/runtime-signal-partition", () => ({ usePhiSignalRuntimePartition: () => "site" }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };

function Brand() {
  return <span>{(usePhiSiteBrand() as { name?: string } | null)?.name}</span>;
}

describe("the Theme the Server states", () => {
  it("is taken over when it changes, as after a publish and a refresh", () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const render = (name: string) => act(() => {
      root.render(
        <PhiRootLiveThemeProvider
          siteKey="s"
          siteTheme={{ brand: { name }, shape: { controls: corners } } as never}
          locale={undefined}
          initialMode="light"
          themeModePreference="light"
          initialLocale="en"
          availableLocales={["en"]}
          fonts={{}}
          themeState={{ themes: { light: {}, dark: {} }, chromeOverlayVariables: {} } as never}
          fontFamilies={[]}
          presets={[{ key: "phis", version: 1, title: "PhiS", palette: {} }] as never}
          rootClassName=""
          rootStyle={{}}
        >
          <Brand />
        </PhiRootLiveThemeProvider>,
      );
    });

    render("before");
    expect(container.textContent).toBe("before");
    render("after");
    expect(container.textContent).toBe("after");
    act(() => root.unmount());
  });
});

describe("the palettes the root holds", () => {
  it("is the followed one until the Builder Area offers its catalogue, and keeps the rest afterwards", () => {
    const followed = { key: "phis", version: 1, title: "PhiS", palette: {} };
    const other = { key: "other", version: 1, title: "Other", palette: {} };
    const container = document.createElement("div");
    const root = createRoot(container);
    const render = (builder: boolean) => act(() => {
      root.render(
        <PhiRootLiveThemeProvider
          siteKey="s"
          siteTheme={{ preset: "phis", shape: { controls: corners } } as never}
          locale={undefined}
          initialMode="light"
          themeModePreference="light"
          initialLocale="en"
          availableLocales={["en"]}
          fonts={{}}
          themeState={{ themes: { light: {}, dark: {} }, chromeOverlayVariables: {} } as never}
          fontFamilies={[]}
          presets={[followed] as never}
          rootClassName=""
          rootStyle={{}}
        >
          {builder ? (
            <PhiThemeBlockCatalogProvider catalog={{ palettes: [followed, other] } as never}>
              <span />
            </PhiThemeBlockCatalogProvider>
          ) : null}
        </PhiRootLiveThemeProvider>,
      );
    });

    render(false);
    expect(config.paletteKeys).toEqual(["phis"]);
    render(true);
    expect(config.paletteKeys).toEqual(["phis", "other"]);
    render(false);
    expect(config.paletteKeys).toEqual(["phis", "other"]);
    act(() => root.unmount());
  });
});
