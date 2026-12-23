// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PhiConfigProvider } from "../../root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../root/phi-root-theme-resolver";
import { resolvePhiPublishedThemeCustomColors } from "../../../theme/phi-theme-palette";
import { PhiSignalRuntimePartitionProvider } from "../../runtime/runtime-signal-partition";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../theme/phi-theme-presets";
import { PhiCollapsibleLayout } from "./phi-collapsible-layout-client";
import { usePhiBaseLayoutSlotOpen } from "../phi-layout-slot-state";

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

const open: Record<string, boolean> = {};

function record(name: string, isOpen: boolean) {
  open[name] = isOpen;
}

function Section({ name }: { name: string }) {
  record(name, usePhiBaseLayoutSlotOpen());
  return <span>{`${name} body`}</span>;
}

// Unmounted before the DOM goes: work React still has scheduled must not run without a window.
afterEach(cleanup);

describe("a Collapsible", () => {
  it("tells what a panel holds whether it is open", async () => {
    const view = render(
      <PhiConfigProvider
        locale={undefined}
        fonts={{}}
        fontFamilies={[]}
        mode="light"
        theme={themeState.themes.light}
        presets={PHI_CORE_THEME_PRESET_PLUGINS}
        customColors={resolvePhiPublishedThemeCustomColors(siteTheme, "light", PHI_CORE_THEME_PRESET_PLUGINS)}
        rootClassName=""
        rootStyle={{}}
        controlShape="rounded"
      >
      <PhiSignalRuntimePartitionProvider id="collapsible-slot-open-test" kind="site" context={{}}>
      <PhiCollapsibleLayout
        accordion
        slots={[<Section key="first" name="first" />, <Section key="second" name="second" />]}
        slotKeys={["slot_0", "slot_1"]}
        slotTitles={["First", "Second"]}
        defaultOpenSlotKeys={["slot_0"]}
      />
      </PhiSignalRuntimePartitionProvider>
      </PhiConfigProvider>,
    );
    await act(async () => { fireEvent.click(view.getByText("Second")); });
    expect(open).toEqual({ first: false, second: true });
    await act(async () => { fireEvent.click(view.getByText("First")); });
    expect(open).toEqual({ first: true, second: false });
  });
});
