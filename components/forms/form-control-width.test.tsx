// @vitest-environment happy-dom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { PhiFormDescriptor } from "@phis/contracts/forms";

import { PhiFormControl } from "../controls/phi-form-control";
import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";

/*
 * FORMS.md, "Control widths": the Form draws a box around each field's Control that writes its width as
 * custom properties -- its type's maximum, a select's own width from its options, or the field's
 * `config.sizing` -- and none around a Control that keeps its own.
 */
const literal = (value: string) => ({ kind: "literal" as const, value });
const DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: "widths",
  fields: [
    { key: "name", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text, label: literal("Name") },
    {
      key: "answer",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: literal("Answer"),
      options: [{ value: "yes", label: literal("Yes") }, { value: "no", label: literal("No") }],
    },
    {
      key: "code",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: literal("Code"),
      config: { sizing: { mode: "fixed", width: 144 } },
    },
    { key: "active", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.switch, label: literal("Active") },
  ],
};

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

afterEach(cleanup);

describe("a Form's Control widths", () => {
  it("bounds a text, fits a select to its options, holds a stated width and leaves a switch alone", async () => {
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
        <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>
          <PhiFormControl descriptor={DESCRIPTOR} submitOnEnter={false} onSubmit={() => undefined} />
        </PhiIntlLocaleProvider>
      </PhiConfigProvider>,
    );
    await waitFor(() => expect(view.container.querySelector(".ant-select")).not.toBeNull());
    const boxes = [...view.container.querySelectorAll<HTMLElement>(".phi-form-control-width")];
    expect(boxes).toHaveLength(3);
    const [name, answer, code] = boxes;
    expect(name!.style.getPropertyValue("--phi-form-control-max-width")).toBe("610px");
    expect(name!.style.getPropertyValue("--phi-form-control-width")).toBe("");
    // The widest of "Yes" and "No" -- the six characters an empty box keeps -- and the box around them.
    expect(answer!.style.getPropertyValue("--phi-form-control-width")).toBe("max(calc(6ch + 26px + 1.25em), 144px)");
    expect(answer!.querySelector(".ant-select")).not.toBeNull();
    expect(code!.style.getPropertyValue("--phi-form-control-width")).toBe("144px");
    expect(view.container.querySelector(".ant-switch")?.closest(".phi-form-control-width")).toBeNull();
  });
});
