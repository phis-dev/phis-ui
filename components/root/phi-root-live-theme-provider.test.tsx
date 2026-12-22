// @vitest-environment happy-dom

import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { PhiRootLiveThemeProvider, usePhiSiteBrand } from "./phi-root-live-theme-provider";

vi.mock("./phi-config-provider", () => ({
  PhiConfigProvider: ({ children }: { children: ReactNode }) => children,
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
