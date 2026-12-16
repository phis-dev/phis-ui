// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PhiConfigProvider } from "../../../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../../../components/root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../../../../theme/phi-theme-palette";
import { PhiDescriptionWidgetClient } from "./client";

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

afterEach(cleanup);

describe("the Description's eyebrow", () => {
  it("is set as every other eyebrow -- small capitals in the tertiary colour -- and is no pill", () => {
    const { container } = render(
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
        <PhiDescriptionWidgetClient labels={{ eyebrow: "Welcome", title: "Sign in" }} config={undefined as never} />
      </PhiConfigProvider>,
    );
    const eyebrow = screen.getByText("Welcome");
    expect(eyebrow.style.textTransform).toBe("uppercase");
    expect(eyebrow.style.display).toBe("block");
    expect(container.querySelector(".ant-tag")).toBeNull();
  });
});
