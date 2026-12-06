// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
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
  PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS,
  fillPhiFormNullWhenEmptyFields,
} from "./form-provider-contract";

vi.mock("../runtime/runtime-module-calendar-adapter-client-manifest", async () => {
  const { PHI_GREGORY_CALENDAR_ADAPTER_CLIENT: adapter } = await import("../calendar/gregory-calendar-adapter-client");
  return { usePhiCalendarAdapterClient: () => adapter };
});

/*
 * The `date` field (FORMS.md, "Field and validation Providers"): one calendar day, sent as `YYYY-MM-DD`,
 * and `null` when it holds none -- untouched or cleared, never absent and never "".
 */
const DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: "days",
  fields: [
    { key: "from", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.date, label: { kind: "literal", value: "From" } },
    { key: "to", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.date, label: { kind: "literal", value: "To" } },
  ],
};

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function mount(initialValues: Record<string, unknown>) {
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
      <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>
        <PhiFormControl
          ref={ref}
          descriptor={DESCRIPTOR}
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

describe("the date field", () => {
  it("is a shared field type whose value is a string", () => {
    expect(PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS.find((entry) => entry.key === PHI_FORM_FIELD_PROVIDER_KEYS.date))
      .toMatchObject({ title: "Date", valueType: "string", presentation: "control" });
  });

  it("sends the day it holds as YYYY-MM-DD, and null for one it does not", async () => {
    const { view, submit } = mount({ from: "2026-12-06" });
    // The Control loads as the field is drawn.
    await waitFor(() => expect(view.container.querySelectorAll(".ant-picker input")).toHaveLength(2));
    expect((view.container.querySelectorAll(".ant-picker input")[0] as HTMLInputElement).value).toContain("2026");
    expect(await submit()).toEqual({ from: "2026-12-06", to: null });
  });

  it("sends null once the day is cleared, never an empty text", async () => {
    const { view, submit } = mount({ from: "2026-12-06", to: "2026-12-31" });
    await waitFor(() => expect(view.container.querySelectorAll(".ant-picker-clear")).toHaveLength(2));
    const clear = view.container.querySelectorAll(".ant-picker-clear")[1] as HTMLElement;
    await act(async () => {
      fireEvent.mouseDown(clear);
      fireEvent.mouseUp(clear);
      fireEvent.click(clear);
    });
    expect(await submit()).toEqual({ from: "2026-12-06", to: null });
  });

  it("fills null only for a date field the submit holds empty", () => {
    const fields = [
      { key: "day", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.date },
      { key: "hidden", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.date },
      { key: "note", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text },
    ];
    expect(fillPhiFormNullWhenEmptyFields(fields, { day: "", note: undefined })).toEqual({ day: null, note: undefined });
    expect(fillPhiFormNullWhenEmptyFields(fields, { day: undefined })).toEqual({ day: null });
    const values = { day: "2026-12-06" };
    expect(fillPhiFormNullWhenEmptyFields(fields, values)).toBe(values);
  });
});
