import { describe, expect, it } from "vitest";
import { PhisAddonSecretFieldFlag, type PhisAddonSecretKind } from "@phis/contracts/addon";

import { PHI_FORM_FIELD_PROVIDER_KEYS } from "../forms/form-provider-contract";
import {
  buildPhiSecretInstanceFormDescriptor,
  buildPhiSecretInstanceFormValues,
  phiSecretInstanceFormFieldKey,
  readPhiSecretInstanceFormRequest,
} from "./secret-instance-form";

const F = PhisAddonSecretFieldFlag;
const KIND: PhisAddonSecretKind = {
  key: "smtp.relay",
  label: "SMTP relay",
  description: "A mail relay.",
  flags: 0,
  fields: [
    { name: "username", label: "User name", flags: F.Public },
    { name: "password", label: "Password", flags: 0 },
    { name: "token", label: "Token", flags: F.Optional },
    { name: "privateKey", label: "Private key", flags: F.Multiline, maxLength: 8000 },
  ],
};

const field = (descriptor: ReturnType<typeof buildPhiSecretInstanceFormDescriptor>, name: string) =>
  descriptor.fields.find((entry) => entry.key === phiSecretInstanceFormFieldKey(name))!;

describe("the credential form generated from a kind", () => {
  it("draws secrets as password inputs, Multiline as text areas, Public as plain inputs", () => {
    const descriptor = buildPhiSecretInstanceFormDescriptor(KIND, "create");
    expect(field(descriptor, "username").fieldProviderKey).toBe(PHI_FORM_FIELD_PROVIDER_KEYS.text);
    expect(field(descriptor, "password").fieldProviderKey).toBe(PHI_FORM_FIELD_PROVIDER_KEYS.password);
    expect(field(descriptor, "password").autoComplete).toBe("new-password");
    const key = field(descriptor, "privateKey");
    expect(key.fieldProviderKey).toBe(PHI_FORM_FIELD_PROVIDER_KEYS.textarea);
    expect(key.autoComplete).toBe("off");
    expect(key.config).toMatchObject({ spellCheck: false, maxLength: 8000 });
  });

  it("requires every field that is not Optional", () => {
    const descriptor = buildPhiSecretInstanceFormDescriptor(KIND, "create");
    expect(field(descriptor, "password").validation).toHaveLength(1);
    expect(field(descriptor, "token").validation).toBeUndefined();
  });

  it("says `stored` through placeholderWhen on secret fields of a replace only", () => {
    const create = buildPhiSecretInstanceFormDescriptor(KIND, "create");
    expect(field(create, "password").placeholderWhen).toBeUndefined();
    const replace = buildPhiSecretInstanceFormDescriptor(KIND, "replace");
    expect(field(replace, "password").placeholderWhen).toMatchObject({
      when: { source: "form", valuePath: "secretStatus", operator: "equals", value: "stored" },
      text: { kind: "literal", value: "•••••••• stored" },
    });
    expect(field(replace, "username").placeholderWhen).toBeUndefined();
  });

  it("never prefills a secret: not on create, not on replace, not even where a Public map names one", () => {
    const create = buildPhiSecretInstanceFormValues(KIND, null);
    expect(create.secretStatus).toBe("");
    const replace = buildPhiSecretInstanceFormValues(KIND, {
      label: "Main relay",
      // A contract violation on purpose: a secret's name among the Public fields must not reach the form.
      publicFields: { username: "mailer", password: "hunter2", token: "t0k3n" },
    });
    expect(replace).toMatchObject({ label: "Main relay", secretStatus: "stored", field_username: "mailer" });
    for (const name of ["password", "token", "privateKey"]) {
      expect(replace[phiSecretInstanceFormFieldKey(name)]).toBe("");
    }
    expect(JSON.stringify(replace)).not.toContain("hunter2");
    expect(JSON.stringify(replace)).not.toContain("t0k3n");
    for (const descriptorField of buildPhiSecretInstanceFormDescriptor(KIND, "replace").fields) {
      expect(descriptorField.initialValue).toBeUndefined();
    }
  });

  it("sends every field of the kind by its declared name, an empty optional one as an empty string", () => {
    const request = readPhiSecretInstanceFormRequest(KIND, {
      label: "  Relay ",
      secretStatus: "stored",
      field_username: "mailer",
      field_password: "pw",
      stray: "x",
    });
    expect(request).toEqual({
      label: "Relay",
      fields: { username: "mailer", password: "pw", token: "", privateKey: "" },
    });
  });
});
