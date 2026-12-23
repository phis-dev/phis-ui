import { describe, expect, it } from "vitest";

import { PHI_FORM_FIELD_PROVIDER_KEYS } from "../../../components/forms/form-provider-contract";
import { PHI_AUTH_ADMIN_SETTINGS_RUNTIME_MODULE_FORMS } from "./admin-settings-forms";

describe("the grace deadline day", () => {
  it("is a date field", () => {
    const form = PHI_AUTH_ADMIN_SETTINGS_RUNTIME_MODULE_FORMS.find((entry) => entry.descriptor.fields.some((field) => field.key === "graceUntil"));
    const field = form?.descriptor.fields.find((entry) => entry.key === "graceUntil");
    expect(field?.fieldProviderKey).toBe(PHI_FORM_FIELD_PROVIDER_KEYS.date);
  });
});

describe("the second-factor policy Form", () => {
  it("asks for the requirement, its audience, the transition day and the recovery code switch, and nothing else", () => {
    const form = PHI_AUTH_ADMIN_SETTINGS_RUNTIME_MODULE_FORMS.find((entry) => entry.descriptor.fields.some((field) => field.key === "audience"));
    expect(form?.descriptor.fields.map((field) => [field.key, field.fieldProviderKey])).toEqual([
      ["required", PHI_FORM_FIELD_PROVIDER_KEYS.switch],
      ["audience", PHI_FORM_FIELD_PROVIDER_KEYS.checkboxGroup],
      ["graceUntil", PHI_FORM_FIELD_PROVIDER_KEYS.date],
      ["recoveryCodes", PHI_FORM_FIELD_PROVIDER_KEYS.switch],
    ]);
    // The values Core's `admin/factor-policy` takes as they are.
    expect(form?.descriptor.fields[1]?.options?.map((option) => option.value)).toEqual(["staff", "customers"]);
  });
});
