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
import type { PhiCalendarAdapterClient, PhiCalendarAdapterDatePickerProps } from "../../types/calendar";
import { PHI_GREGORY_CALENDAR_ADAPTER_KEY } from "../../types/calendar-keys";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS,
  type PhiSharedFormFieldTypeDescriptor,
} from "./form-provider-contract";
import { checkPhiFormDescriptorFields } from "./form-descriptor-field-check";
import { readPhiFormCalendarFieldConfig } from "./temporal-field";

/*
 * The `calendarAdapterKey` of a `date` or `datetime` field (FORMS.md, "Calendars"): the registered adapter the day
 * or moment is shown and picked through. The value stays ISO whichever it is.
 */
const OTHER_ADAPTER_KEY = "@test/pkg/calendars/hebrew" as const;
const asked: { key: string; props: PhiCalendarAdapterDatePickerProps }[] = [];

vi.mock("../runtime/runtime-module-calendar-adapter-client-manifest", async () => {
  const { PHI_GREGORY_CALENDAR_ADAPTER_CLIENT: gregory } = await import("../calendar/gregory-calendar-adapter-client");
  /*
   * Another calendar's adapter, as a Module would register one: it draws its own picker and answers the
   * ISO day the reader's pick means, here the 24th of December 2026 for any pick.
   */
  const other: PhiCalendarAdapterClient = {
    key: "@test/pkg/calendars/hebrew",
    calendarSystem: "hebrew",
    renderDatePicker: (props) => {
      asked.push({ key: "@test/pkg/calendars/hebrew", props });
      return (
        <button
          type="button"
          data-calendar="hebrew"
          onClick={() => props.onChange?.(props.precision === "datetime"
            ? { mode: "single", value: { kind: "datetime", value: {
                calendar: "hebrew", localDateTime: "2026-12-24T09:00:00", timeZone: "UTC", instant: "2026-12-24T09:00:00.000Z",
              } } }
            : { mode: "single", value: { kind: "date", value: { calendar: "hebrew", isoDate: "2026-12-24" } } })}
        >
          pick
        </button>
      );
    },
    renderCalendar: () => null,
  };
  return {
    usePhiCalendarAdapterClient: (key: string) => {
      if (key === gregory.key) return gregory;
      if (key === other.key) return other;
      throw new Error(`Calendar adapter "${key}" is not available from the active runtime modules.`);
    },
  };
});

function descriptor(calendar?: unknown): PhiFormDescriptor {
  const config = calendar === undefined ? undefined : { calendarAdapterKey: calendar };
  return {
    schemaVersion: 1,
    key: "calendar-days",
    fields: [
      { key: "day", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.date, label: { kind: "literal", value: "Day" }, config },
      { key: "at", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.datetime, label: { kind: "literal", value: "At" }, config },
    ],
  };
}

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function mount(form: PhiFormDescriptor, initialValues: Record<string, unknown>) {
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
          descriptor={form}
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

afterEach(() => {
  cleanup();
  asked.length = 0;
});

describe("the calendar of a date and a datetime field", () => {
  it("is a setting of both, chosen among the calendar adapters", () => {
    for (const key of [PHI_FORM_FIELD_PROVIDER_KEYS.date, PHI_FORM_FIELD_PROVIDER_KEYS.datetime]) {
      const descriptor: PhiSharedFormFieldTypeDescriptor | undefined =
        PHI_SHARED_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS.find((entry) => entry.key === key);
      const settings = descriptor?.settingsFields ?? [];
      expect(settings).toContainEqual(expect.objectContaining({ key: "calendarAdapterKey", type: "calendar-adapter" }));
    }
  });

  it("is the Gregorian adapter where none is stated, and the one named otherwise", () => {
    expect(readPhiFormCalendarFieldConfig(undefined)).toEqual({ calendarAdapterKey: PHI_GREGORY_CALENDAR_ADAPTER_KEY });
    expect(readPhiFormCalendarFieldConfig({ calendarAdapterKey: OTHER_ADAPTER_KEY })).toEqual({ calendarAdapterKey: OTHER_ADAPTER_KEY });
    expect(() => readPhiFormCalendarFieldConfig({ calendarAdapterKey: "hebrew" })).toThrow(/config\.calendarAdapterKey/);
  });

  it("draws the Gregorian picker when it is named, and sends ISO", async () => {
    const { view, submit } = mount(descriptor(PHI_GREGORY_CALENDAR_ADAPTER_KEY), { day: "2026-12-06", at: "2026-12-06T10:00:00.000Z" });
    await waitFor(() => expect(view.container.querySelectorAll(".ant-picker input")).toHaveLength(2));
    expect(await submit()).toEqual({ day: "2026-12-06", at: "2026-12-06T10:00:00.000Z" });
  });

  it("shows the value through another calendar's adapter and sends the ISO day and instant it answers", async () => {
    const { view, submit } = mount(descriptor(OTHER_ADAPTER_KEY), { day: "2026-12-06", at: null });
    await waitFor(() => expect(view.container.querySelectorAll("[data-calendar=hebrew]")).toHaveLength(2));
    // The adapter is handed the ISO value, in its own calendar system.
    const day = asked.filter((entry) => entry.props.precision === "date").at(-1)!.props.selection;
    expect(day).toEqual({ mode: "single", value: { kind: "date", value: { calendar: "hebrew", isoDate: "2026-12-06" } } });
    const [dayButton, atButton] = [...view.container.querySelectorAll<HTMLElement>("[data-calendar=hebrew]")];
    await act(async () => {
      fireEvent.click(dayButton!);
      fireEvent.click(atButton!);
    });
    expect(await submit()).toEqual({ day: "2026-12-24", at: "2026-12-24T09:00:00.000Z" });
  });

  it("is refused where it is made when it names no adapter key", () => {
    expect(checkPhiFormDescriptorFields(descriptor(OTHER_ADAPTER_KEY))).toEqual([]);
    expect(checkPhiFormDescriptorFields(descriptor("hebrew"))).toEqual([
      expect.stringContaining('Field "day": Config field "config.calendarAdapterKey" expects a calendar adapter key'),
      expect.stringContaining('Field "at": Config field "config.calendarAdapterKey" expects a calendar adapter key'),
    ]);
  });
});
