import { createPhiConfigReader } from "../widgets/config/strict-config-reader";

/**
 * The `display` field (FORMS.md): a value shown in the Form and never sent. It takes its value as every
 * field does -- the record the Form opens on, `initialValue`, the placement's `initialValues` -- and draws
 * it as text; the submit leaves its key out (`omitPhiFormDisplayFields`), so a handler, and a Core route
 * that refuses a field it does not name, never sees it. It is a field of the Form all the same, so a
 * placement's `titleFromRecord` may name it.
 *
 * `config.format` is how the value reads: `text` (the default) as it stands, `date` as a day in the page's
 * locale, `datetime` as a moment in the page's locale and the Site's time zone. Read strictly.
 */
export const PHI_FORM_DISPLAY_FIELD_FORMATS = ["text", "date", "datetime"] as const;

export type PhiFormDisplayFieldFormat = (typeof PHI_FORM_DISPLAY_FIELD_FORMATS)[number];

export type PhiFormDisplayFieldConfig = {
  format: PhiFormDisplayFieldFormat;
};

export function readPhiFormDisplayFieldConfig(
  config: Readonly<Record<string, unknown>> | undefined,
): PhiFormDisplayFieldConfig {
  const format = createPhiConfigReader(config ?? {}, "config").oneOf("format", PHI_FORM_DISPLAY_FIELD_FORMATS);
  return { format: format ?? "text" };
}
