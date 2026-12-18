// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { PhiConfigProvider } from "../../../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../../../components/root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../../../../theme/phi-theme-palette";
import { PhiDescriptionWidgetClient } from "./client";
import { PhiDescriptionWidgetEditor } from "./editor";
import { resolvePhiDescriptionStyle } from "./style";

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function withTheme(children: ReactNode) {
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
      {children}
    </PhiConfigProvider>
  );
}

afterEach(cleanup);

describe("the Description's two drawings read one style", () => {
  it("sets the title's and the description's type, and the description's tone colour, the same in both", () => {
    const config = { title: "Title", description: "Words", tone: "success" } as never;
    const client = render(withTheme(
      <PhiDescriptionWidgetClient labels={{ title: "Title", description: "Words" }} config={{ tone: "success" }} />,
    ));
    const clientTitle = client.getByText("Title");
    const clientDescription = client.getByText("Words");
    const clientValues = {
      titleFontSize: clientTitle.style.fontSize,
      titleLineHeight: clientTitle.style.lineHeight,
      descriptionFontSize: clientDescription.style.fontSize,
      descriptionLineHeight: clientDescription.style.lineHeight,
      descriptionColor: clientDescription.style.color,
    };
    cleanup();

    const editor = render(withTheme(<PhiDescriptionWidgetEditor config={config} />));
    const [editorTitle, editorDescription] = Array.from(editor.container.querySelectorAll("textarea")).slice(-2) as HTMLElement[];
    // The first textarea is the eyebrow when shown; title and description are the two that follow it.
    const titleField = editor.container.querySelector("textarea[placeholder='Title']") as HTMLElement ?? editorTitle;
    const descriptionField = editor.container.querySelector("textarea[placeholder='Description']") as HTMLElement ?? editorDescription;
    const editorValues = {
      titleFontSize: titleField.style.fontSize,
      titleLineHeight: titleField.style.lineHeight,
      descriptionFontSize: descriptionField.style.fontSize,
      descriptionLineHeight: descriptionField.style.lineHeight,
      descriptionColor: descriptionField.style.color,
    };

    expect(editorValues).toEqual(clientValues);
    expect(clientValues.descriptionColor).toContain("success");
  });

  it("falls back to the secondary text colour without a tone", () => {
    const look = resolvePhiDescriptionStyle(
      { paddingLG: 24, paddingMD: 16, paddingXS: 4, colorTextSecondary: "grey" },
      undefined,
    );
    expect(look.descriptionColor).toBe("grey");
    expect(look.stackGap).toBe(24);
  });
});
