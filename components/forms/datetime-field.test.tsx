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
 * With no `config.timeZone` the zone is the one the page shows times in.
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

function mount(timeZone: string | undefined, initialValues: Record<string, unknown>, siteTimeZone = "UTC") {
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
      <PhiIntlLocaleProvider locale="en" timeZone={siteTimeZone} renderedAt={0}>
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
  const pick = async (text: string) => {
    await act(async () => {
      fireEvent.mouseDown(input()!);
      fireEvent.focus(input()!);
      fireEvent.change(input()!, { target: { value: text } });
      fireEvent.keyDown(input()!, { key: "Enter", code: "Enter", keyCode: 13 });
      fireEvent.blur(input()!);
    });
  };
  const submit = async () => {
    await act(async () => { ref.current!.submit(); });
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    return onSubmit.mock.calls.at(-1)![0] as Record<string, unknown>;
  };
  return { input, pick, submit };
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
    const { input, pick, submit } = mount("Europe/Zurich", { at: "2026-12-06T10:00:00.000Z" });
    await waitFor(() => expect(input()).not.toBeNull());
    await pick("2026-12-06 11:00:00");
    expect(await submit()).toEqual({ at: "2026-12-06T10:00:00.000Z" });
    await pick("2026-12-06 12:00:00");
    expect(await submit()).toEqual({ at: "2026-12-06T11:00:00.000Z" });
  });

  it.each([
    ["Europe/Zurich", "summer", "2026-07-06T10:00:00.000Z", "2026-07-06 12:00:00"],
    ["Europe/Zurich", "winter", "2026-12-06T11:00:00.000Z", "2026-12-06 12:00:00"],
    ["UTC", "summer", "2026-07-06T12:00:00.000Z", "2026-07-06 12:00:00"],
  ])("takes the Site's zone %s where none is stated (%s)", async (siteZone, _season, instant, wallTime) => {
    const { input, pick, submit } = mount(undefined, { at: instant }, siteZone);
    await waitFor(() => expect(input()).not.toBeNull());
    expect(input()!.value).toBe(wallTime);
    await pick(wallTime.replace("12:00:00", "13:00:00"));
    expect(await submit()).toEqual({ at: new Date(Date.parse(instant) + 3_600_000).toISOString() });
  });

  it("converts a pick with the offset of the picked day, not of the held one", async () => {
    const { input, pick, submit } = mount(undefined, { at: "2026-07-06T10:00:00.000Z" }, "Europe/Zurich");
    await waitFor(() => expect(input()).not.toBeNull());
    await pick("2026-12-06 12:00:00");
    expect(await submit()).toEqual({ at: "2026-12-06T11:00:00.000Z" });
  });

  it("lets a stated zone win over the Site's", async () => {
    const { input } = mount("UTC", { at: "2026-07-06T10:00:00.000Z" }, "Europe/Zurich");
    await waitFor(() => expect(input()).not.toBeNull());
    expect(input()!.value).toBe("2026-07-06 10:00:00");
  });

  it("is refused where it is made with a zone Intl does not know", () => {
    expect(checkPhiFormDescriptorFields(descriptor("Europe/Zurich"))).toEqual([]);
    expect(checkPhiFormDescriptorFields(descriptor("Mars/Olympus"))).toEqual([
      expect.stringContaining('Field "at": Config field "config.timeZone" expects an IANA time zone'),
    ]);
  });
});
