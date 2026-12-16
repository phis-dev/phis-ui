// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { PhiFormDescriptor } from "@phis/contracts/forms";

import { PhiFormControl } from "../controls/phi-form-control";
import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import { PHI_FORM_ENTER_OFF_SELECTOR } from "./form-descriptor-contract";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";

/*
 * The marker a dialog's primary button reads (OVERLAYS.md, "Footer"): a Form that does not submit on
 * Enter says so on its `<form>`, so Enter in it is left alone by the dialog as well.
 */
afterEach(cleanup);

const DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: "note",
  fields: [{ key: "note", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text, label: { kind: "literal", value: "Note" } }],
};

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function mount(submitOnEnter: boolean) {
  return render(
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
        <PhiFormControl descriptor={DESCRIPTOR} submitOnEnter={submitOnEnter} onSubmit={() => undefined} />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
}

describe("a Form's Enter marker", () => {
  it("stands on the form element when Enter does not submit", () => {
    const { container } = mount(false);
    const form = container.querySelector("form");
    expect(form?.getAttribute("data-phi-form-enter")).toBe("off");
    expect(form?.matches(PHI_FORM_ENTER_OFF_SELECTOR)).toBe(true);
  });

  it("is absent when Enter submits", () => {
    const { container } = mount(true);
    const form = container.querySelector("form");
    expect(form).not.toBeNull();
    expect(form?.hasAttribute("data-phi-form-enter")).toBe(false);
  });
});
