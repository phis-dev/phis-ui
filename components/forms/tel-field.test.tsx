// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PhiFormDescriptor } from "../../types/form-descriptor";
import { PhiFormControl } from "../controls/phi-form-control";
import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import { PHI_FORM_FIELD_PROVIDER_KEYS, PHI_FORM_VALIDATION_PROVIDER_KEYS } from "./form-provider-contract";

/*
 * The `tel` field (FORMS.md): a calling-code list joined to the number input, one string value in E.164.
 */

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

const DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: "telephone",
  fields: [{
    key: "phone",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.tel,
    label: { kind: "literal", value: "Phone" },
    validation: [{
      providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.tel,
      message: { kind: "literal", value: "Not a number" },
    }],
  }],
};

function mount(initialValues: Record<string, unknown>, locale = "de-CH") {
  const onValuesChange = vi.fn();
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
      <PhiIntlLocaleProvider locale={locale} timeZone="UTC" renderedAt={0}>
        <PhiFormControl
          descriptor={DESCRIPTOR}
          size="small"
          initialValues={initialValues}
          submitOnEnter={false}
          onSubmit={() => undefined}
          onValuesChange={onValuesChange}
        />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
  const input = () => waitFor(() => {
    const element = view.container.querySelector<HTMLInputElement>("input[type='tel']");
    expect(element).not.toBeNull();
    return element!;
  });
  return { view, onValuesChange, input };
}

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

describe("a tel field in a Form", () => {
  it("draws a calling-code list and the number input, the list named and the input labelled by the field", async () => {
    const { view, input } = mount({ phone: "+41791234567" });
    const number = await input();
    expect(number.value).toBe("791234567");
    expect(view.container.querySelector("label[for]")?.getAttribute("for")).toBe(number.id);
    expect(view.container.querySelector("[aria-label='Country calling code']")).not.toBeNull();
    expect(view.container.querySelector(".ant-select-content")?.textContent).toContain("+41");
    expect(view.container.querySelector(".ant-space-compact")).not.toBeNull();
  });

  it("shows the placeholder while the value and the locale name no country", async () => {
    const { view, input } = mount({}, "de");
    await input();
    expect(view.container.querySelector(".ant-select-placeholder")?.textContent).toBe("+…");
  });

  it("writes E.164 without spaces, the trunk zero dropped, from the locale's country", async () => {
    const { input, onValuesChange } = mount({});
    const number = await input();
    await act(async () => { fireEvent.change(number, { target: { value: "079 123 45 67" } }); });
    await waitFor(() => expect(onValuesChange).toHaveBeenCalled());
    expect(onValuesChange.mock.calls.at(-1)?.[1]).toEqual({ phone: "+41791234567" });
  });

  it("holds nothing, not an empty string, once the number is cleared", async () => {
    const { input, onValuesChange } = mount({ phone: "+41791234567" });
    const number = await input();
    await act(async () => { fireEvent.change(number, { target: { value: "" } }); });
    await waitFor(() => expect(onValuesChange).toHaveBeenCalled());
    const values = onValuesChange.mock.calls.at(-1)?.[1] as Record<string, unknown>;
    expect(values.phone === undefined || values.phone === null).toBe(true);
  });
});
