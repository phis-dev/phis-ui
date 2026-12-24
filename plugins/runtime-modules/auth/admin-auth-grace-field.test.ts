import { describe, expect, it } from "vitest";

import { resolvePhiFormLayout } from "../../../components/forms/form-descriptor-contract";
import { resolvePhiFormFieldWidth } from "../../../components/forms/form-field-width";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "../../../components/forms/form-provider-contract";
import { evaluatePhiRuntimeConditionExpression } from "../../../types/runtime-condition";
import { PHI_AUTH_ADMIN_SETTINGS_RUNTIME_MODULE_FORMS } from "./admin-settings-forms";

const form = PHI_AUTH_ADMIN_SETTINGS_RUNTIME_MODULE_FORMS.find((entry) =>
  entry.descriptor.fields.some((field) => field.key === "staffRequirement"));

describe("the second-factor policy Form", () => {
  it("asks for each audience's level and day, the email code and the recovery code switch, and nothing else", () => {
    expect(form?.descriptor.fields.map((field) => [field.key, field.fieldProviderKey])).toEqual([
      ["staffRequirement", PHI_FORM_FIELD_PROVIDER_KEYS.select],
      ["staffGraceUntil", PHI_FORM_FIELD_PROVIDER_KEYS.date],
      ["customersRequirement", PHI_FORM_FIELD_PROVIDER_KEYS.select],
      ["customersGraceUntil", PHI_FORM_FIELD_PROVIDER_KEYS.date],
      ["emailCode", PHI_FORM_FIELD_PROVIDER_KEYS.switch],
      ["recoveryCodes", PHI_FORM_FIELD_PROVIDER_KEYS.switch],
    ]);
    expect(form?.descriptor.fields[0]?.options?.map((option) => option.value))
      .toEqual(["optional", "second-factor", "strong-second-factor"]);
  });

  it("gives the level room to be read at every width", () => {
    const layout = resolvePhiFormLayout(form!.descriptor.layout);
    // Under 610 the label stands above, so the select has the whole row.
    expect([layout.control.compact, layout.control.medium]).toEqual([{ start: 1, end: 25 }, { start: 1, end: 25 }]);
    expect(layout.control.wide.start).toBeGreaterThan(1);
    for (const audience of ["staff", "customers"]) {
      const level = form!.descriptor.fields.find((field) => field.key === `${audience}Requirement`)!;
      expect(resolvePhiFormFieldWidth(level)).toEqual({ fitOptions: true, minWidth: "377px" });
    }
  });

  it("shows an audience's day only while something is required of it", () => {
    for (const audience of ["staff", "customers"]) {
      const when = form!.descriptor.fields.find((field) => field.key === `${audience}GraceUntil`)!.visibleWhen!;
      const shown = (value: string) =>
        evaluatePhiRuntimeConditionExpression(when, { form: { [`${audience}Requirement`]: value } }) === "matched";
      expect([shown("optional"), shown("second-factor"), shown("strong-second-factor")]).toEqual([false, true, true]);
    }
  });
});
