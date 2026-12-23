import { describe, expect, it, vi } from "vitest";

const manifest = vi.hoisted(() => vi.fn(async () => ({ passwordMinLength: 16 })));
vi.mock("server-only", () => ({}));
vi.mock("../../../gateway/auth-public-manifest", () => ({ fetchPhiPublicAuthManifest: manifest }));
vi.mock("../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core", internalToken: "t" }),
}));

import { PHI_AUTH_RUNTIME_MODULE_FORMS } from "./forms";
import { PHI_SHARED_FORM_IDS } from "../../../components/forms/shared-form-ids";
import { PHI_FORM_VALIDATION_PROVIDER_KEYS } from "../../../components/forms/form-provider-contract";

describe("the Forms that set a password", () => {
  it.each([
    [PHI_SHARED_FORM_IDS.registration, "fields.password.minLength"],
    [PHI_SHARED_FORM_IDS.resetPasswordConfirm, "fields.password.minLength"],
    [PHI_SHARED_FORM_IDS.profilePassword, "feedback.errorPasswordShort"],
  ])("%s checks and says the Site's minimum length", async (formId, messageKey) => {
    const definition = PHI_AUTH_RUNTIME_MODULE_FORMS.find((form) => form.formId === formId)!;
    const context = { runtime: { site: { key: "acme" } } } as never;
    const labels = { [messageKey]: "Mindestens %1 Zeichen." };
    const adapted = await definition.adaptForm!(context, { descriptor: definition.descriptor, labels });
    const rules = adapted.descriptor.fields.flatMap((field) => field.validation ?? [])
      .filter((rule) => rule.providerKey === PHI_FORM_VALIDATION_PROVIDER_KEYS.minLength);
    expect(rules.map((rule) => rule.config?.min)).toEqual([16]);
    expect(adapted.labels[messageKey]).toBe("Mindestens 16 Zeichen.");
    expect(labels[messageKey]).toBe("Mindestens %1 Zeichen.");
    expect(manifest).toHaveBeenCalledWith(expect.objectContaining({ siteKey: "acme" }));
  });
});
