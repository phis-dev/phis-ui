import { isPhiFormAnswerPath, resolvePhiFormErrorText } from "@phis/contracts/forms";

import { isPhiRecord } from "../../helpers/is-record";
import type { PhiCmsFormWidgetSuccessText } from "../../types/core-widget-placements";

/*
 * What a Form Widget's `feedback` says when a submit is accepted, with values of the handler's answer in
 * it where the placement asks for them (FORMS.md, "Form Widget"). Not a second template: the refusal's
 * (`PhiFormErrorTemplateDescriptor`, "Refusal values"), held to the same rules and filled by the same
 * resolver, with words the placement has already translated.
 */

function placeholderNumbers(text: string) {
  return new Set((text.match(/%\d+/gu) ?? []).map((placeholder) => Number(placeholder.slice(1))));
}

function readText(value: unknown, path: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Form feedback ${path} must be a non-empty text.`);
  }
  return value.trim();
}

/**
 * The placement's `feedback.successText`, or null where it states none. Strict, as the refusal's parser
 * is: a template whose placeholders are not exactly `%1` to `%n` for its `n` params, a param that is no
 * field name or dotted path into the answer (`isPhiFormAnswerPath`: `recordedSince`,
 * `document.paymentState.state`, `lines.0.label`) or repeats, or an `otherwise` that is missing or holds a
 * placeholder is refused, because each would put a sentence nobody wrote in front of a reader.
 */
export function readPhiFormWidgetSuccessText(value: unknown): PhiCmsFormWidgetSuccessText | null {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  if (typeof value === "string") return value.trim();
  if (!isPhiRecord(value)) {
    throw new Error(`Form feedback.successText ${JSON.stringify(value)} is no text and no { template, params, otherwise }.`);
  }
  const template = readText(value.template, "successText.template");
  const otherwise = readText(value.otherwise, "successText.otherwise");
  const params = Array.isArray(value.params) ? value.params : [];
  if (params.length === 0 || !params.every(isPhiFormAnswerPath) || new Set(params).size !== params.length) {
    throw new Error("Form feedback successText.params must name at least one field or dotted path of the answer, each once.");
  }
  const numbers = placeholderNumbers(template);
  if (numbers.size !== params.length || params.some((_, index) => !numbers.has(index + 1))) {
    throw new Error(
      `Form feedback successText.template must hold %1 to %${params.length} for its ${params.length} params and no other placeholder: ${JSON.stringify(template)}.`,
    );
  }
  if (placeholderNumbers(otherwise).size > 0) {
    throw new Error(`Form feedback successText.otherwise holds no placeholder: ${JSON.stringify(otherwise)}.`);
  }
  return { template, params: params as string[], otherwise };
}

/**
 * What the success says for this answer: the text, the template filled -- each param read by the contract's
 * `readPhiFormAnswerValue`, own data properties only and an index only into an array -- or `otherwise`
 * without its values.
 */
export function resolvePhiFormWidgetSuccessText(text: PhiCmsFormWidgetSuccessText, answer: unknown): string {
  if (typeof text === "string") return text;
  return resolvePhiFormErrorText(
    {
      template: { kind: "literal", value: text.template },
      params: text.params,
      otherwise: { kind: "literal", value: text.otherwise },
    },
    isPhiRecord(answer) ? answer : null,
  );
}
