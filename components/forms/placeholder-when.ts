import type { PhiFormFieldDescriptor, PhiFormFieldPlaceholderWhenDescriptor } from "@phis/contracts/forms";

/**
 * A placeholder that depends on the Form's values: `placeholderWhen` on any field (FORMS.md,
 * "Placeholders that follow a value"). Where `when` holds, `text` is the placeholder; where it does not,
 * the field's own `placeholder` stands, or none.
 *
 * It is a descriptor key beside `visibleWhen`, parsed strictly by `@phis/contracts/forms`: the condition
 * is the shared runtime-condition expression with the sources a Form accepts (`form`, `controller`) and
 * no `optionFlag`; the text a Form text (a label reference or a literal), so it is translated like every
 * other placeholder.
 *
 * Meant for what an empty Control cannot say by itself: a secret that is stored and never sent back reads
 * `stored` from a status the record carries (a hidden field the condition reads), never from the value.
 */
export type PhiFormPlaceholderWhen = PhiFormFieldPlaceholderWhenDescriptor;

export function readPhiFormPlaceholderWhen(
  field: Pick<PhiFormFieldDescriptor, "placeholderWhen">,
): PhiFormPlaceholderWhen | undefined {
  return field.placeholderWhen;
}
