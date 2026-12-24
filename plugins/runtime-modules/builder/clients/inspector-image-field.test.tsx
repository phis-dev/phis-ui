// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiConfigProvider } from "../../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../../components/root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../theme/phi-theme-presets";
import { PHI_INSPECTOR_WIDGET_DEFAULT_LABELS } from "../../../../components/widgets/label-types/inspector";
import { resolvePhiPublishedThemeCustomColors } from "../../../../theme/phi-theme-palette";
import type { PhiCmsConfigField } from "../../../../types/cms-plugins";
import { renderPhiInspectorConfigField } from "./inspector-config-field";

vi.mock("../../../../components/media/phi-media-picker-binding", () => ({
  PhiMediaPickerBinding: ({ onAssetClear }: { onAssetClear?: () => void }) =>
    <button type="button" onClick={onAssetClear}>clear</button>,
}));
vi.mock("../../../../components/media/use-authoring-asset-details", () => ({ usePhiAuthoringAssetDetails: () => null }));

/* The words of an image field's rows come from the Inspector's label set, not from the control. */
const field: PhiCmsConfigField = { key: "image", type: "image", label: "Picture" };
const fieldLabels = {
  ...PHI_INSPECTOR_WIDGET_DEFAULT_LABELS.fields,
  imageVariant: "Fassung",
  imageUrl: "Adresse",
  imageAltText: "Alternativtext",
};

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({
  siteTheme,
  fonts: {},
  presets: PHI_CORE_THEME_PRESET_PLUGINS,
});

const renderField = (config: Record<string, unknown>, onChange?: (patch: Record<string, unknown>) => void) =>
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
      {renderPhiInspectorConfigField({ field, value: undefined, defaultValue: undefined, config, disabled: false, fieldLabels, ...(onChange ? { onChange } : {}) })}
    </PhiConfigProvider>,
  );

afterEach(cleanup);

describe("an image field in the Inspector", () => {
  it("names the address and the description rows by the labels", () => {
    renderField({});
    expect(screen.getByText("Adresse")).toBeTruthy();
    expect(screen.getByText("Alternativtext")).toBeTruthy();
  });

  it("says that the picture was removed, so bound content is cleared too", () => {
    const onChange = vi.fn();
    renderField({ sourceKind: "asset", assetId: 1 }, onChange);
    screen.getByText("clear").click();
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ sourceKind: "url", assetId: null }));
  });

  it("names the rendition row by the labels once a picture is chosen", () => {
    renderField({ sourceKind: "asset", assetId: 1 });
    expect(screen.getByText("Fassung")).toBeTruthy();
    expect(screen.queryByText("Adresse")).toBeNull();
  });
});
