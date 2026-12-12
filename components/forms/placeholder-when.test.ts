import { describe, expect, it } from "vitest";

import { checkPhiFormDescriptorFields } from "./form-descriptor-field-check";
import { readPhiFormPlaceholderWhen } from "./placeholder-when";

const when = { source: "form", valuePath: "status", operator: "equals", value: "configured" } as const;
const text = { kind: "label", key: "stored", fallback: "stored" } as const;

describe("readPhiFormPlaceholderWhen", () => {
  it("reads a condition and a Form text, and nothing where absent", () => {
    expect(readPhiFormPlaceholderWhen(undefined)).toBeUndefined();
    expect(readPhiFormPlaceholderWhen({ placeholderWhen: { when, text } })).toEqual({ when, text });
  });

  it("refuses what is malformed", () => {
    expect(() => readPhiFormPlaceholderWhen({ placeholderWhen: { when, text: "stored" } })).toThrow(/Form text/);
    expect(() => readPhiFormPlaceholderWhen({ placeholderWhen: { when: { nope: 1 }, text } })).toThrow(/condition/);
    expect(() => readPhiFormPlaceholderWhen({ placeholderWhen: { when, text, extra: 1 } })).toThrow(/no "extra"/);
    expect(() => readPhiFormPlaceholderWhen({
      placeholderWhen: { when: { source: "form", valuePath: "a", operator: "optionFlag", flag: 1 }, text },
    })).toThrow(/optionFlag/);
  });
});

describe("placeholderWhen in the descriptor check", () => {
  const secret = { key: "secret", fieldProviderKey: "password", config: { placeholderWhen: { when, text } } };
  it("accepts a condition reading another field and flags a missing one", () => {
    expect(checkPhiFormDescriptorFields({ fields: [secret, { key: "status", fieldProviderKey: "hidden" }] as never })).toEqual([]);
    expect(checkPhiFormDescriptorFields({ fields: [secret] as never })[0]).toMatch(/no field of its Form/);
  });
});
