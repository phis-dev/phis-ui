// @vitest-environment happy-dom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PhiFormDescriptor } from "@phis/contracts/forms";

import { PhiFormControl, type PhiFormControlHandle } from "../controls/phi-form-control";
import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
  PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS,
  omitPhiFormDisplayFields,
} from "./form-provider-contract";
import { checkPhiFormDescriptorFields } from "./form-descriptor-field-check";
import { readPhiFormDisplayFieldConfig } from "./display-field";
import { formatPhiFormDisplayFieldValue } from "./display-form-control";

/*
 * The `display` field (FORMS.md, "Field and validation Providers"): a value shown in the Form -- the line
 * of the record a dialog acts on -- and never part of what the Form sends.
 */
const DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: "close-row",
  fields: [
    { key: "rateId", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    { key: "summary", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.display, label: { kind: "literal", value: "Row" } },
    {
      key: "since",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.display,
      label: { kind: "literal", value: "Since" },
      config: { format: "date" },
    },
    { key: "note", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text, label: { kind: "literal", value: "Note" } },
  ],
};

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function mount(initialValues: Record<string, unknown>, descriptor: PhiFormDescriptor = DESCRIPTOR) {
  const onSubmit = vi.fn();
  const ref = createRef<PhiFormControlHandle>();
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
      <PhiIntlLocaleProvider locale="en" timeZone="Pacific/Honolulu" renderedAt={0}>
        <PhiFormControl
          ref={ref}
          descriptor={descriptor}
          labels={{}}
          initialValues={initialValues}
          submitOnEnter={false}
          onSubmit={onSubmit}
        />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
  const submit = async () => {
    await act(async () => { ref.current!.submit(); });
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    return onSubmit.mock.calls.at(-1)![0] as Record<string, unknown>;
  };
  return { view, submit };
}

afterEach(cleanup);

describe("the display field", () => {
  it("is a shared field type with a format as its one setting", () => {
    expect(PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS.find((entry) => entry.key === PHI_FORM_FIELD_PROVIDER_KEYS.display))
      .toMatchObject({ title: "Display", presentation: "control", settingsFields: [{ key: "format", type: "choice" }] });
  });

  it("shows the value it is given and leaves it out of what the Form sends", async () => {
    const { view, submit } = mount({ rateId: "r1", summary: "DE · general · taxable 19 %", since: "2026-12-06", note: "x" });
    await waitFor(() => expect(view.container.textContent).toContain("DE · general · taxable 19 %"));
    // A day is the day it names, whatever the Site's zone: Honolulu is ten hours behind UTC.
    expect(view.container.textContent).toContain("Dec 6, 2026");
    expect(await submit()).toEqual({ rateId: "r1", note: "x" });
  });

  it("shows a dash for no value and still sends nothing for it", async () => {
    const { view, submit } = mount({ rateId: "r1" });
    await waitFor(() => expect(view.container.textContent).toContain("—"));
    expect(await submit()).toEqual({ rateId: "r1", note: undefined });
  });

  it("is drawn when its visibleWhen reads a value the record gave, and absent when the record has none", async () => {
    const shown: PhiFormDescriptor = {
      ...DESCRIPTOR,
      fields: [
        { key: "customerNumber", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.display, label: { kind: "literal", value: "Customer number" }, visibleWhen: { source: "form", valuePath: "customerNumber", operator: "truthy" } },
      ],
    };
    const withNumber = mount({ customerNumber: "SKE-0010225" }, shown);
    await waitFor(() => expect(withNumber.view.container.textContent).toContain("SKE-0010225"));
    cleanup();
    const without = mount({ customerNumber: null }, shown);
    await waitFor(() => expect(without.view.container.textContent).not.toContain("Customer number"));
  });

  it("omits only display fields, and only where the values hold them", () => {
    const values = { rateId: "r1", summary: "s", note: "x" };
    expect(omitPhiFormDisplayFields(DESCRIPTOR.fields, values)).toEqual({ rateId: "r1", note: "x" });
    const without = { rateId: "r1" };
    expect(omitPhiFormDisplayFields(DESCRIPTOR.fields, without)).toBe(without);
  });

  it("reads texts, numbers and lists of them, and formats days and moments", () => {
    const intl = { locale: "en", timeZone: "UTC" };
    expect(formatPhiFormDisplayFieldValue("DE", "text", intl)).toBe("DE");
    expect(formatPhiFormDisplayFieldValue(0, "text", intl)).toBe("0");
    expect(formatPhiFormDisplayFieldValue(["DE", "US-CA"], "text", intl)).toBe("DE, US-CA");
    expect(formatPhiFormDisplayFieldValue("", "text", intl)).toBeNull();
    expect(formatPhiFormDisplayFieldValue({ a: 1 }, "text", intl)).toBeNull();
    expect(formatPhiFormDisplayFieldValue(true, "text", intl)).toBeNull();
    expect(formatPhiFormDisplayFieldValue("2026-12-06T10:30:00.000Z", "datetime", intl)).toBe("Dec 6, 2026, 10:30 AM");
  });

  it("reads its format strictly, and is refused where it is made with a rule or another format", () => {
    expect(readPhiFormDisplayFieldConfig(undefined)).toEqual({ format: "text" });
    expect(() => readPhiFormDisplayFieldConfig({ format: "money" })).toThrow(/config\.format/);
    expect(checkPhiFormDescriptorFields(DESCRIPTOR)).toEqual([]);
    expect(checkPhiFormDescriptorFields({
      fields: [
        {
          key: "summary",
          fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.display,
          validation: [{ providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required }],
        },
        { key: "since", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.display, config: { format: "money" } },
      ],
    })).toEqual([
      'Field "summary" is a display field, which sends nothing and validates nothing.',
      expect.stringContaining('Field "since": Config field "config.format" expects one of'),
    ]);
  });
});
