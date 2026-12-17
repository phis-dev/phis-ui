import { describe, expect, it } from "vitest";

import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";
import { PHI_LOGIN_FORM_DESCRIPTOR, PHI_PROVIDER_LINK_CONFIRMATION_FORM_DESCRIPTOR } from "./shared-form-descriptors";

describe("provider link confirmation form", () => {
  it("lays out like the login form, with the reason shown above the password and never sent", () => {
    // No stacked layout of its own: the label stands left of the field as it does in the login form.
    expect("layout" in PHI_PROVIDER_LINK_CONFIRMATION_FORM_DESCRIPTOR).toBe(false);
    expect("layout" in PHI_LOGIN_FORM_DESCRIPTOR).toBe(false);
    expect(PHI_PROVIDER_LINK_CONFIRMATION_FORM_DESCRIPTOR.fields.map((field) => [field.key, field.fieldProviderKey])).toEqual([
      ["notice", PHI_FORM_FIELD_PROVIDER_KEYS.display],
      ["password", PHI_FORM_FIELD_PROVIDER_KEYS.password],
    ]);
  });
});
