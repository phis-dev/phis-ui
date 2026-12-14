// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { PhiIntlLocaleProvider } from "../../../../components/root/phi-intl-locale";
import { PhiConfigProvider } from "../../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../../components/root/phi-root-theme-resolver";
import { PHI_INSPECTOR_WIDGET_DEFAULT_LABELS } from "../../../../components/widgets/label-types/inspector";
import { PhiCmsFlags } from "../../../../constants/phi-cms";
import { hasPhiConfigFlag } from "../../../../helpers/flags";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../../../theme/phi-theme-palette";
import type { PhiDeveloperBuilderRegionDraft } from "../developer-workspace-types";
import { PhiDeveloperBuilderRegionInspectorWidgetClient } from "./region-inspector";

/*
 * The Sider's Collapsible flag is the Region's own `config.flags` bit (`PhiCmsFlags.Collapsible`); the
 * Inspector sets and clears it, and the collapse bar's Brand field shows only while it is set.
 */

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });
const labels = PHI_INSPECTOR_WIDGET_DEFAULT_LABELS.regionVisibility;

let latest: PhiDeveloperBuilderRegionDraft | null = null;

function Harness({ regionKey, regionConfig }: { regionKey: string; regionConfig?: Record<string, unknown> }) {
  const [draft, setDraft] = useState<PhiDeveloperBuilderRegionDraft>({ regionConfig } as never);
  useEffect(() => {
    latest = draft;
  }, [draft]);
  return (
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
      <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>
        <PhiDeveloperBuilderRegionInspectorWidgetClient
          section="geometry"
          selectedStructureNodeKind="region"
          selectedRegionKey={regionKey}
          currentDraft={draft}
          onDraftChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>
  );
}

/* A field row is its label beside the control: the switch is the one in the label's row. */
function collapsibleSwitch(): HTMLElement {
  let row = screen.getByText(labels.siderCollapsible).parentElement;
  while (row && row.querySelectorAll('[role="switch"]').length === 0) {
    row = row.parentElement;
  }
  return within(row as HTMLElement).getByRole("switch");
}

afterEach(() => {
  cleanup();
  latest = null;
});

describe("the Region Inspector's Collapsible switch", () => {
  for (const regionKey of ["sider_left", "sider_right"]) {
    it(`sets and clears the flag on ${regionKey}, and the Brand field follows it`, () => {
      render(<Harness regionKey={regionKey} regionConfig={{ flags: PhiCmsFlags.FullHeight }} />);
      expect(screen.queryByText(labels.siderBrand)).toBeNull();

      fireEvent.click(collapsibleSwitch());
      expect(hasPhiConfigFlag(latest?.regionConfig, PhiCmsFlags.Collapsible)).toBe(true);
      expect(hasPhiConfigFlag(latest?.regionConfig, PhiCmsFlags.FullHeight)).toBe(true);
      expect(screen.getByText(labels.siderBrand)).toBeTruthy();

      fireEvent.click(collapsibleSwitch());
      expect(hasPhiConfigFlag(latest?.regionConfig, PhiCmsFlags.Collapsible)).toBe(false);
      expect(hasPhiConfigFlag(latest?.regionConfig, PhiCmsFlags.FullHeight)).toBe(true);
      expect(screen.queryByText(labels.siderBrand)).toBeNull();
    });
  }

  it("is not offered on other Regions", () => {
    render(<Harness regionKey="header_main" />);
    expect(screen.queryByText(labels.siderCollapsible)).toBeNull();
  });
});
