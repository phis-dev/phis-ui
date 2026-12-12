import { describe, expect, it } from "vitest";

import { checkPhiFormDescriptorFields } from "./form-descriptor-field-check";
import { readPhiFormPlaceholderWhen } from "./placeholder-when";

const when = { source: "form", valuePath: "status", operator: "equals", value: "configured" } as const;
const text = { kind: "label", key: "stored", fallback: "stored" } as const;

describe("readPhiFormPlaceholderWhen", () => {
  it("reads a condition and a Form text, and nothing where absent", () => {
    expect(readPhiFormPlaceholderWhen({})).toBeUndefined();
    expect(readPhiFormPlaceholderWhen({ placeholderWhen: { when, text } })).toEqual({ when, text });
  });
});

describe("placeholderWhen in the descriptor check", () => {
  const secret = { key: "secret", fieldProviderKey: "password", placeholderWhen: { when, text } };
  it("accepts a condition reading another field and flags a missing one", () => {
    expect(checkPhiFormDescriptorFields({ fields: [secret, { key: "status", fieldProviderKey: "hidden" }] as never })).toEqual([]);
    expect(checkPhiFormDescriptorFields({ fields: [secret] as never })[0]).toMatch(/no field of its Form/);
  });
});
