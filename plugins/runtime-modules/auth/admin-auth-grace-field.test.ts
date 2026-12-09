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
