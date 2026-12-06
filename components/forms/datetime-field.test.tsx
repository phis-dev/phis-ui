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
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";

vi.mock("../runtime/runtime-module-calendar-adapter-client-manifest", async () => {
  const { PHI_GREGORY_CALENDAR_ADAPTER_CLIENT: adapter } = await import("../calendar/gregory-calendar-adapter-client");
  return { usePhiCalendarAdapterClient: () => adapter };
});

import { checkPhiFormDescriptorFields } from "./form-descriptor-field-check";

/*
 * The `datetime` field in a zone (FORMS.md, "Field and validation Providers"): the instant is shown as the
 * wall time it reads in `config.timeZone` and a pick is converted back through the same zone. It once
 * showed the UTC wall time and converted through the zone, so an unchanged re-pick moved the instant.
 */
function descriptor(timeZone: unknown): PhiFormDescriptor {
  return {
    schemaVersion: 1,
    key: "moments",
    fields: [{
      key: "at",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.datetime,
      label: { kind: "literal", value: "At" },
      config: { timeZone },
    }],
  };
}

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function mount(timeZone: string, initialValues: Record<string, unknown>) {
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
          descriptor={descriptor(timeZone)}
          labels={{}}
          initialValues={initialValues}
          submitOnEnter={false}
          onSubmit={onSubmit}
        />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
  const input = () => view.container.querySelector<HTMLInputElement>(".ant-picker input");
  const submit = async () => {
    await act(async () => { ref.current!.submit(); });
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    return onSubmit.mock.calls.at(-1)![0] as Record<string, unknown>;
  };
  return { input, submit };
}

afterEach(cleanup);

describe("the datetime field in a time zone", () => {
  it("shows the wall time of its zone and sends the instant it holds", async () => {
    const { input, submit } = mount("Europe/Zurich", { at: "2026-12-06T10:00:00.000Z" });
    await waitFor(() => expect(input()).not.toBeNull());
    expect(input()!.value).toBe("2026-12-06 11:00:00");
    expect(await submit()).toEqual({ at: "2026-12-06T10:00:00.000Z" });
  });

  it("sends the same instant for the wall time picked again unchanged, and a later one an hour later", async () => {
    const { input, submit } = mount("Europe/Zurich", { at: "2026-12-06T10:00:00.000Z" });
    await waitFor(() => expect(input()).not.toBeNull());
    const pick = async (text: string) => {
      await act(async () => {
        fireEvent.mouseDown(input()!);
        fireEvent.focus(input()!);
        fireEvent.change(input()!, { target: { value: text } });
        fireEvent.keyDown(input()!, { key: "Enter", code: "Enter", keyCode: 13 });
        fireEvent.blur(input()!);
      });
    };
    await pick("2026-12-06 11:00:00");
    expect(await submit()).toEqual({ at: "2026-12-06T10:00:00.000Z" });
    await pick("2026-12-06 12:00:00");
    expect(await submit()).toEqual({ at: "2026-12-06T11:00:00.000Z" });
  });

  it("is refused where it is made with a zone Intl does not know", () => {
    expect(checkPhiFormDescriptorFields(descriptor("Europe/Zurich"))).toEqual([]);
    expect(checkPhiFormDescriptorFields(descriptor("Mars/Olympus"))).toEqual([
      expect.stringContaining('Field "at": Config field "config.timeZone" expects an IANA time zone'),
    ]);
  });
});
