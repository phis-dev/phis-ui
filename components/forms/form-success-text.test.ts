import { describe, expect, it } from "vitest";

import { parsePhiFormWidgetConfig } from "./form-widget-config";
import { readPhiFormWidgetSuccessText, resolvePhiFormWidgetSuccessText } from "./form-success-text";

/*
 * A Form Widget's success with values of the handler's answer in it (FORMS.md, "Form Widget", `feedback`):
 * the refusal's template by the refusal's rules, with words the placement translated already.
 */
const CONFIRMED = {
  template: "Bestätigt. %1 Verkäufe wurden seit diesem Tag zum alten Satz erfasst.",
  params: ["recordedSince"],
  otherwise: "Bestätigt.",
};

describe("a Form Widget's success text", () => {
  it("fills the answer's values into the translated template", () => {
    const text = readPhiFormWidgetSuccessText(CONFIRMED)!;
    expect(resolvePhiFormWidgetSuccessText(text, { change: {}, recordedSince: 3 }))
      .toBe("Bestätigt. 3 Verkäufe wurden seit diesem Tag zum alten Satz erfasst.");
    // A value is a value: one that holds a placeholder is not filled again.
    expect(resolvePhiFormWidgetSuccessText(
      readPhiFormWidgetSuccessText({ template: "%1 and %2", params: ["a", "b"], otherwise: "Done." })!,
      { a: "%2", b: "x" },
    )).toBe("%2 and x");
  });

  it("fills values a dotted path names in the answer", () => {
    const text = readPhiFormWidgetSuccessText({
      template: "Payment recorded. The subscription period was not settled: %1",
      params: ["periodRefusal.error"],
      otherwise: "Payment recorded.",
    })!;
    expect(resolvePhiFormWidgetSuccessText(text, { document: {}, period: null, periodRefusal: { code: "invalid_state", error: "The period is void." } }))
      .toBe("Payment recorded. The subscription period was not settled: The period is void.");
    expect(resolvePhiFormWidgetSuccessText(text, { document: {}, period: { index: 2 }, periodRefusal: null })).toBe("Payment recorded.");
  });

  it("says otherwise where the answer lacks the value, holds it empty or as anything but a text or a number", () => {
    const text = readPhiFormWidgetSuccessText(CONFIRMED)!;
    for (const answer of [null, undefined, {}, { recordedSince: "  " }, { recordedSince: [1] }, { recordedSince: Number.NaN }]) {
      expect(resolvePhiFormWidgetSuccessText(text, answer)).toBe("Bestätigt.");
    }
  });

  it("is a plain text as it was", () => {
    expect(readPhiFormWidgetSuccessText("  Saved.  ")).toBe("Saved.");
    expect(readPhiFormWidgetSuccessText("")).toBeNull();
    expect(readPhiFormWidgetSuccessText(undefined)).toBeNull();
    expect(resolvePhiFormWidgetSuccessText("Saved.", { recordedSince: 3 })).toBe("Saved.");
  });

  it("refuses a template the refusal's parser would refuse", () => {
    for (const [value, reason] of [
      [{ ...CONFIRMED, params: [] }, /params/u],
      [{ ...CONFIRMED, params: ["recordedSince", "recordedSince"] }, /params/u],
      [{ ...CONFIRMED, params: ["change..id"] }, /params/u],
      [{ ...CONFIRMED, params: ["0.id"] }, /params/u],
      [{ ...CONFIRMED, params: ["recordedSince", "other"] }, /%1 to %2/u],
      [{ ...CONFIRMED, template: "Confirmed %2." }, /%1 to %1/u],
      [{ template: CONFIRMED.template, params: CONFIRMED.params }, /otherwise/u],
      [{ ...CONFIRMED, otherwise: "Confirmed %1." }, /otherwise/u],
      [42, /no text/u],
    ] as const) {
      expect(() => readPhiFormWidgetSuccessText(value)).toThrow(reason);
    }
  });

  it("is what the Widget's config reads under feedback.successText", () => {
    expect(parsePhiFormWidgetConfig({ feedback: { mode: "message", successText: CONFIRMED } }).feedback)
      .toEqual({ mode: "message", successText: CONFIRMED });
    expect(parsePhiFormWidgetConfig({ feedback: { mode: "notification", successText: " Saved. " } }).feedback)
      .toEqual({ mode: "notification", successText: "Saved." });
  });
});
