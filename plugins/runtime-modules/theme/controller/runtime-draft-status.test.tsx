// @vitest-environment happy-dom

/*
 * The Theme Controller on the real signal bus: what it broadcasts reaches its own listener, which a mocked
 * bus never shows.
 */

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PHI_HISTORY_DEFAULT_LABELS } from "../../../../components/widgets/label-types/history";
import { PHI_RELEASE_DEFAULT_LABELS } from "../../../../components/widgets/label-types/release";
import { PhiSignalRuntimePartitionProvider } from "../../../../components/runtime/runtime-signal-partition";
import { PhiThemeControllerRuntime } from "./runtime";

vi.mock("../../../../components/runtime/use-phi-application-feedback", () => {
  const showMessage = () => undefined;
  return { usePhiApplicationFeedback: () => ({ showMessage }) };
});
vi.mock("../../../../components/root/phi-config-provider", () => ({ usePhiConfig: () => ({ presets: [] }) }));
vi.mock("../../../../components/root/phi-theme-block-catalog-provider", () => ({
  usePhiThemeBlockCatalog: () => ({ sets: [], palettes: [] }),
}));
vi.mock("../../../../theme/phi-theme-composition", () => ({ resolvePhiThemeComposition: () => ({}) }));
vi.mock("../materialize-images", () => ({
  materializePhiThemeModuleBlocks: async (theme: unknown) => ({ theme }),
  materializePhiThemeBrandLogo: async (theme: unknown) => theme,
  materializePhiThemeBrandSignet: async (theme: unknown) => theme,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const published = { mode: "light", preset: "phis", presetVersion: 1 };

afterEach(() => vi.unstubAllGlobals());

describe("Theme Controller and its own draft status", () => {
  it("reads the stored Theme once", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ published, draft: null, publishedRevisionId: 1, submission: null }));
    vi.stubGlobal("fetch", fetchMock);
    const root = createRoot(document.createElement("div"));

    await act(async () => {
      root.render(
        <PhiSignalRuntimePartitionProvider id="area" kind="area" context={{ siteKey: "s", area: "builder" }}>
          <PhiThemeControllerRuntime
            runtime={{ area: "builder", site: { key: "s", theme: published } } as never}
            config={{} as never}
            setOptions={[]}
            selectLabels={{ published: "Published", draft: "Draft" } as never}
            historyLabels={PHI_HISTORY_DEFAULT_LABELS}
            releaseLabels={PHI_RELEASE_DEFAULT_LABELS}
          />
        </PhiSignalRuntimePartitionProvider>,
      );
    });
    for (let round = 0; round < 5; round += 1) {
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    }

    // One read says the Theme and what stands submitted.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });
});
