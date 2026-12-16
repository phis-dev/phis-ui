import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.stubGlobal("fetch", async (input: unknown) => {
  throw new Error(`no Core in this test: ${String(input)}`);
});

import { parsePhiFormDescriptor } from "@phis/contracts/forms";

import { evaluatePhiRuntimeConditionExpression } from "../../../types/runtime-condition";
import { PHI_USER_MANAGEMENT_FORM_IDS, PHI_USER_MANAGEMENT_RUNTIME_MODULE_FORMS } from "./forms";

function rolesField(formId: string) {
  const form = PHI_USER_MANAGEMENT_RUNTIME_MODULE_FORMS.find((entry) => entry.formId === formId);
  if (!form) throw new Error(`no form ${formId}`);
  const parsed = parsePhiFormDescriptor(form.descriptor);
  const field = parsed.fields.find((entry) => entry.key === "roles");
  if (!field?.options) throw new Error("no roles options");
  return field;
}

function disabledFor(formId: string, roles: string[]) {
  return Object.fromEntries(rolesField(formId).options!.map((option) => [
    option.value,
    option.disabledWhen !== undefined &&
      evaluatePhiRuntimeConditionExpression(option.disabledWhen, { form: { roles } }) === "matched",
  ]));
}

describe("the Admin user dialog's customer number", () => {
  it("is shown on the edit form only, read only, and hidden where the record has none", () => {
    const fieldOf = (formId: string) => parsePhiFormDescriptor(PHI_USER_MANAGEMENT_RUNTIME_MODULE_FORMS.find((entry) => entry.formId === formId)!.descriptor)
      .fields.find((entry) => entry.key === "customerNumber");
    expect(fieldOf(PHI_USER_MANAGEMENT_FORM_IDS.create)).toBeUndefined();
    const field = fieldOf(PHI_USER_MANAGEMENT_FORM_IDS.edit)!;
    expect(field.fieldProviderKey).toMatch(/\/display$/u);
    expect(evaluatePhiRuntimeConditionExpression(field.visibleWhen!, { form: { customerNumber: "PHI-0000041" } })).toBe("matched");
    expect(evaluatePhiRuntimeConditionExpression(field.visibleWhen!, { form: { customerNumber: null } })).not.toBe("matched");
  });
});

describe("the Admin users forms' role options", () => {
  for (const formId of [PHI_USER_MANAGEMENT_FORM_IDS.create, PHI_USER_MANAGEMENT_FORM_IDS.edit]) {
    it(`${formId}: nothing is disabled while no role is checked`, () => {
      expect(Object.values(disabledFor(formId, [])).some(Boolean)).toBe(false);
    });

    it(`${formId}: every other role is disabled while admin is checked`, () => {
      const disabled = disabledFor(formId, ["admin"]);
      expect(disabled.admin).toBe(false);
      expect(Object.entries(disabled).filter(([key]) => key !== "admin").every(([, value]) => value)).toBe(true);
    });

    it(`${formId}: admin is disabled while any other role is checked`, () => {
      const disabled = disabledFor(formId, ["editor", "builder"]);
      expect(disabled.admin).toBe(true);
      expect(disabled.builder).toBe(false);
    });
  }
});
