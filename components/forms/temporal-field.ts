import type { PhiCalendarAdapterKey } from "../../types/calendar";
import { PHI_GREGORY_CALENDAR_ADAPTER_KEY, isPhiCalendarAdapterKey } from "../../types/calendar-keys";
import { createPhiConfigReader } from "../widgets/config/strict-config-reader";

/**
 * The `date` and `datetime` fields' calendar (FORMS.md, "Calendars"): the registered calendar adapter
 * the Control shows and takes the value through -- `config.calendarAdapterKey`, a `PhiCalendarAdapterKey` (the name the
 * `date-input` Widget gives the same setting), the
 * Gregorian adapter where none is stated. It changes what the reader sees and picks, never the value:
 * that stays ISO (`YYYY-MM-DD`, an ISO instant) in every calendar, so a handler, Core and an Add-on read
 * one shape. Read strictly: a value that is no adapter key throws a `PhiConfigError`, and an adapter no
 * active Module registers throws where the picker asks for it (`usePhiCalendarAdapterClient`).
 */
export type PhiFormCalendarFieldConfig = {
  calendarAdapterKey: PhiCalendarAdapterKey;
};

export function readPhiFormCalendarFieldConfig(
  config: Readonly<Record<string, unknown>> | undefined,
): PhiFormCalendarFieldConfig {
  const reader = createPhiConfigReader(config ?? {}, "config");
  const calendarAdapterKey = reader.value(
    "calendarAdapterKey",
    "a calendar adapter key (`<package>/calendars/<id>`)",
    (value) => isPhiCalendarAdapterKey(value) ? value : undefined,
  );
  return { calendarAdapterKey: calendarAdapterKey ?? PHI_GREGORY_CALENDAR_ADAPTER_KEY };
}

/**
 * The `datetime` field's zone (FORMS.md): `config.timeZone`, an IANA zone the moment is shown and picked in,
 * `null` where none is stated: the Control then takes the zone the page shows times in
 * (`usePhiIntlTimeZone`). The value is the instant whatever the zone. Read strictly: a zone `Intl`
 * does not know is refused rather than shown in another.
 */
export type PhiFormDateTimeFieldConfig = {
  timeZone: string | null;
};

function readTimeZone(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value.trim() });
    return value.trim();
  } catch {
    return undefined;
  }
}

export function readPhiFormDateTimeFieldConfig(
  config: Readonly<Record<string, unknown>> | undefined,
): PhiFormDateTimeFieldConfig {
  const timeZone = createPhiConfigReader(config ?? {}, "config").value("timeZone", "an IANA time zone (`Europe/Zurich`)", readTimeZone);
  return { timeZone: timeZone ?? null };
}

/**
 * The `time` field's config (FORMS.md): `seconds`, whether the time is taken and sent to the second
 * (`HH:MM:SS`) rather than to the minute (`HH:MM`). Read strictly.
 */
export type PhiFormTimeFieldConfig = {
  seconds: boolean;
};

export function readPhiFormTimeFieldConfig(
  config: Readonly<Record<string, unknown>> | undefined,
): PhiFormTimeFieldConfig {
  return { seconds: createPhiConfigReader(config ?? {}, "config").boolean("seconds") ?? false };
}
