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
import { checkPhiFormDescriptorFields } from "./form-descriptor-field-check";

/*
 * The `time` field (FORMS.md, "Field and validation Providers"): a wall-clock time, sent as `HH:MM` --
 * `HH:MM:SS` with `seconds` -- and `null` when it holds none, untouched or cleared, never absent or "".
 */
function descriptor(config?: Record<string, unknown>): PhiFormDescriptor {
  return {
    schemaVersion: 1,
    key: "hours",
    fields: [
      { key: "opens", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.time, label: { kind: "literal", value: "Opens" }, config },
      { key: "closes", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.time, label: { kind: "literal", value: "Closes" }, config },
    ],
  };
}

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function mount(initialValues: Record<string, unknown>, config?: Record<string, unknown>) {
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
          descriptor={descriptor(config)}
          labels={{}}
          initialValues={initialValues}
          submitOnEnter={false}
          onSubmit={onSubmit}
        />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
  const inputs = () => [...view.container.querySelectorAll<HTMLInputElement>(".ant-picker input")];
  const submit = async () => {
    await act(async () => { ref.current!.submit(); });
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    return onSubmit.mock.calls.at(-1)![0] as Record<string, unknown>;
  };
  return { view, inputs, submit };
}

afterEach(cleanup);

describe("the time field", () => {
  it("is a shared field type whose value is a string, with seconds as its one setting", () => {
    expect(PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS.find((entry) => entry.key === PHI_FORM_FIELD_PROVIDER_KEYS.time))
      .toMatchObject({ title: "Time", valueType: "string", presentation: "control", settingsFields: [{ key: "seconds", type: "boolean" }] });
  });

  it("shows the time it holds and sends it as it is, and null for one it does not", async () => {
    const { inputs, submit } = mount({ opens: "08:30" });
    await waitFor(() => expect(inputs()).toHaveLength(2));
    expect(inputs()[0]!.value).toBe("08:30");
    expect(inputs()[1]!.value).toBe("");
    expect(await submit()).toEqual({ opens: "08:30", closes: null });
  });

  it("sends a time typed to the minute, or to the second with seconds", async () => {
    const minute = mount({});
    await waitFor(() => expect(minute.inputs()).toHaveLength(2));
    await act(async () => {
      fireEvent.mouseDown(minute.inputs()[0]!);
      fireEvent.focus(minute.inputs()[0]!);
      fireEvent.change(minute.inputs()[0]!, { target: { value: "17:45" } });
      fireEvent.blur(minute.inputs()[0]!);
    });
    expect(await minute.submit()).toEqual({ opens: "17:45", closes: null });
    cleanup();

    const second = mount({ closes: "18:00:30" }, { seconds: true });
    await waitFor(() => expect(second.inputs()).toHaveLength(2));
    expect(second.inputs()[1]!.value).toBe("18:00:30");
    await act(async () => {
      fireEvent.mouseDown(second.inputs()[0]!);
      fireEvent.focus(second.inputs()[0]!);
      fireEvent.change(second.inputs()[0]!, { target: { value: "07:05:09" } });
      fireEvent.blur(second.inputs()[0]!);
    });
    expect(await second.submit()).toEqual({ opens: "07:05:09", closes: "18:00:30" });
  });

  it("sends null once the time is cleared, never an empty text", async () => {
    const { view, submit } = mount({ opens: "08:30", closes: "18:00" });
    await waitFor(() => expect(view.container.querySelectorAll(".ant-picker-clear")).toHaveLength(2));
    const clear = view.container.querySelectorAll(".ant-picker-clear")[1] as HTMLElement;
    await act(async () => {
      fireEvent.mouseDown(clear);
      fireEvent.mouseUp(clear);
      fireEvent.click(clear);
    });
    expect(await submit()).toEqual({ opens: "08:30", closes: null });
  });

  it("fills null for a time field the submit holds empty", () => {
    const fields = [{ key: "opens", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.time }];
    expect(fillPhiFormNullWhenEmptyFields(fields, { opens: "" })).toEqual({ opens: null });
  });

  it("is refused where it is made with a seconds that is no flag", () => {
    expect(checkPhiFormDescriptorFields(descriptor({ seconds: true }))).toEqual([]);
    expect(checkPhiFormDescriptorFields(descriptor({ seconds: "yes" }))).toEqual([
      expect.stringContaining('Field "opens": Config field "config.seconds" expects true or false'),
      expect.stringContaining('Field "closes": Config field "config.seconds" expects true or false'),
    ]);
  });
});
