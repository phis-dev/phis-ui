import { isPhiRecord } from "../../helpers/is-record";
import {
  collectPhiRuntimeValueConditions,
  readPhiRuntimeConditionExpression,
  type PhiRuntimeConditionExpression,
} from "../../types/runtime-condition";
import type { PhiFormTextDescriptor } from "../../types/form-descriptor";

/**
 * A placeholder that depends on the Form's values: `config.placeholderWhen` on any field (FORMS.md,
 * "Placeholders that follow a value"). Where `when` holds, `text` is the placeholder; where it does not,
 * the field's own `placeholder` stands, or none.
 *
 * It is a field `config` entry and not a descriptor key beside `visibleWhen`, because a new descriptor key
 * is the contracts' parser's to know and `config` passes through it untouched. The condition is the
 * shared runtime-condition expression with the sources a Form accepts (`form`, `controller`); the text a
 * Form text (a label reference or a literal), so it is translated like every other placeholder.
 *
 * Meant for what an empty Control cannot say by itself: a secret that is stored and never sent back reads
 * `stored` from a status the record carries (a hidden field the condition reads), never from the value.
 */
export type PhiFormPlaceholderWhen = {
  when: PhiRuntimeConditionExpression;
  text: PhiFormTextDescriptor;
};

const KEYS: ReadonlySet<string> = new Set(["when", "text"]);

function readText(value: unknown, at: string): PhiFormTextDescriptor {
  if (isPhiRecord(value)) {
    if (value.kind === "literal" && typeof value.value === "string") return { kind: "literal", value: value.value };
    if ((value.kind === "label" || value.kind === "config") && typeof value.key === "string" && value.key &&
      typeof value.fallback === "string") {
      return { kind: value.kind, key: value.key, fallback: value.fallback };
    }
  }
  throw new Error(`${at}.text must be a Form text: a label reference or a literal, never a plain string.`);
}

/** Reads `config.placeholderWhen` strictly: a malformed entry is a mistake in the descriptor, not "absent". */
export function readPhiFormPlaceholderWhen(
  config: Readonly<Record<string, unknown>> | undefined,
): PhiFormPlaceholderWhen | undefined {
  const value = config?.placeholderWhen;
  if (value === undefined) return undefined;
  const at = "`config.placeholderWhen`";
  if (!isPhiRecord(value)) throw new Error(`${at} must be an object with \`when\` and \`text\`.`);
  for (const key of Object.keys(value)) {
    if (!KEYS.has(key)) throw new Error(`${at} has no "${key}"; it takes \`when\` and \`text\`.`);
  }
  const when = readPhiRuntimeConditionExpression(value.when);
  if (!when) throw new Error(`${at}.when must be a valid runtime condition expression.`);
  for (const condition of collectPhiRuntimeValueConditions(when)) {
    if (condition.source !== "form" && condition.source !== "controller") {
      throw new Error(`${at}.when may use only form or controller condition sources.`);
    }
    if (condition.operator === "optionFlag") {
      throw new Error(`${at}.when cannot use optionFlag; read a value, as \`equals\` or \`truthy\` do.`);
    }
  }
  return { when, text: readText(value.text, at) };
}
