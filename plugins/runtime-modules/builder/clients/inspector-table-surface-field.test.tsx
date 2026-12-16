// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiConfigProvider } from "../../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../../components/root/phi-root-theme-resolver";
import { PHI_SURFACE_CARD, PHI_SURFACE_WASH } from "../../../../helpers/surface-presets";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../../../theme/phi-theme-palette";
import type { PhiCmsConfigField } from "../../../../types/cms-plugins";
import { renderPhiInspectorConfigField } from "./inspector-config-field";

/* The Table Widget's `presentation.surface` field (TABLES.md "Surface"): it reads the stored ground and writes nothing on its own. */
/* The field as the Table Widget declares it (`plugins/runtime-modules/core/widgets/table/config.ts`); the Builder may not import the Core Module. */
const field: PhiCmsConfigField = {
  key: "presentation.surface",
  type: "table-surface",
  label: "Background",
  colorLabel: "Color",
  options: [
    { value: "theme", label: "Theme" },
    { value: "none", label: "None" },
    { value: "wash", label: "Wash" },
    { value: "color", label: "Color" },
    { value: "other", label: "Preset" },
  ],
};

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function renderField(value: unknown, onChange = vi.fn()) {
  render(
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
      {renderPhiInspectorConfigField({ field, value, defaultValue: undefined, config: {}, disabled: false, onChange })}
    </PhiConfigProvider>,
  );
  return onChange;
}

afterEach(cleanup);

describe("the Table's background field in the Inspector", () => {
  it.each([
    ["Theme", undefined],
    ["None", null],
    ["Wash", PHI_SURFACE_WASH],
    ["Color", { background: { base: { kind: "color", color: "rgba(1, 2, 3, 0.5)" } } }],
    ["Preset", PHI_SURFACE_CARD],
  ])("selects %s for the ground it stands for, without writing", (label, value) => {
    const onChange = renderField(value);
    expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    expect(onChange).not.toHaveBeenCalled();
  });
});
