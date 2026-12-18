// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { PhiConfigProvider } from "../../../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../../../components/root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../../../../theme/phi-theme-palette";
import { PhiSignalRuntimePartitionProvider } from "../../../../../components/runtime/runtime-signal-partition";
import { PhiSimpleTextWidgetClient } from "./client";
import { PhiSimpleTextWidgetEditor } from "./editor";
import { resolvePhiSimpleTextStyle } from "./style";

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
      <PhiSignalRuntimePartitionProvider id="simple-text-style-test" kind="site" context={{}}>
        {children}
      </PhiSignalRuntimePartitionProvider>
    </PhiConfigProvider>
  );
}

afterEach(cleanup);

describe("the Simple Text's resolver", () => {
  it("sets the wrapper and the words from one input", () => {
    const look = resolvePhiSimpleTextStyle({
      fontSize: "14px",
      fontFamily: "serif",
      color: undefined,
      tone: "danger",
      textTransform: "uppercase",
      letterSpacing: "wide" as never,
    });
    expect(look.wrapper.lineHeight).toBe(1.6);
    expect(look.text.textTransform).toBe("uppercase");
    expect(look.toneColor).toContain("error");
  });

  it("lets an author's own colour win over the tone", () => {
    const look = resolvePhiSimpleTextStyle({
      fontSize: undefined,
      fontFamily: undefined,
      color: "#123456",
      tone: "danger",
      textTransform: undefined,
      letterSpacing: undefined,
    });
    expect(look.toneColor).toBeUndefined();
    expect(look.wrapper.lineHeight).toBe("inherit");
  });
});

describe("the Simple Text's two drawings", () => {
  it("show uppercase and the same line-height in the edit field as on the live text", () => {
    const config = { text: "Hello", textTransform: "uppercase", fontSize: "lg" } as never;
    render(withTheme(<PhiSimpleTextWidgetClient blockId={"EQEXTckA4RzIwceA" as never} labels={{ text: "Hello" }} config={config} />));
    const live = screen.getByText("Hello");
    const liveValues = { transform: live.style.textTransform, lineHeight: live.style.lineHeight, fontSize: live.style.fontSize };
    cleanup();

    const editor = render(withTheme(<PhiSimpleTextWidgetEditor text="Hello" config={config} />));
    // The field's own style, as the inline editor writes it out on the hidden copy that sizes it.
    const field = editor.container.querySelector("span[aria-hidden]") as HTMLElement;
    expect({ transform: field.style.textTransform, lineHeight: field.style.lineHeight, fontSize: field.style.fontSize }).toEqual(liveValues);
    expect(liveValues.transform).toBe("uppercase");
  });
});
