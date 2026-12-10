import { describe, expect, it } from "vitest";

import type { PhiFormDescriptor } from "@phis/contracts/forms";

import { PHI_LAYOUT } from "../../theme/phi-tokens";
import { PhiConfigError } from "../widgets/config/strict-config-reader";
import { checkPhiFormDescriptorFields } from "./form-descriptor-field-check";
import { readPhiFormFieldSizing, resolvePhiFormFieldWidth } from "./form-field-width";
import { PHI_FORM_FIELD_PROVIDER_KEYS as KEYS } from "./form-provider-contract";

type Field = PhiFormDescriptor["fields"][number];

const field = (fieldProviderKey: string, config?: Record<string, unknown>, extra: Partial<Field> = {}): Field =>
  ({ key: "value", fieldProviderKey, ...(config ? { config } : {}), ...extra }) as Field;
const max = (px: number) => ({ maxWidth: `${px}px` });

/* FORMS.md, "Control widths": a Control stops where what it holds ends, not where its row does. */
describe("a field's Control width by its type", () => {
  it("fits a choice from a list to its options", () => {
    expect(resolvePhiFormFieldWidth(field(KEYS.select))).toEqual({ fitOptions: true });
    // A multi-select holds a growing list of tags: not fitted, up to 610 like a text.
    expect(resolvePhiFormFieldWidth(field(KEYS.multiSelect))).toEqual(max(PHI_LAYOUT.contentMax));
  });

  it("gives a select that takes typed values, or whose options a server search answers, a text's width", () => {
    expect(resolvePhiFormFieldWidth(field(KEYS.select, { allowCustom: true }))).toEqual(max(PHI_LAYOUT.contentMaxNarrow));
    expect(resolvePhiFormFieldWidth(field(KEYS.multiSelect, { allowCustom: true }))).toEqual(max(PHI_LAYOUT.contentMax));
    const searched = { providerKey: "@phis/ui/options/users", loadMode: "server", search: { enabled: true } };
    expect(resolvePhiFormFieldWidth(field(KEYS.select, undefined, { optionsProvider: searched } as Partial<Field>)))
      .toEqual(max(PHI_LAYOUT.contentMaxNarrow));
    // Searched but filtered in the browser: the whole list is there to measure.
    const local = { ...searched, loadMode: "eager" };
    expect(resolvePhiFormFieldWidth(field(KEYS.select, undefined, { optionsProvider: local } as Partial<Field>)))
      .toEqual({ fitOptions: true });
  });

  it("stops phone numbers and passwords at 233, compact Controls at 377, texts and e-mail addresses at 610 and what runs over lines at the reading measure", () => {
    for (const key of [KEYS.tel, KEYS.password]) {
      expect(resolvePhiFormFieldWidth(field(key)), key).toEqual(max(233));
    }
    for (const key of [KEYS.country, KEYS.cascader, KEYS.slider, KEYS.dimension]) {
      expect(resolvePhiFormFieldWidth(field(key)), key).toEqual(max(377));
    }
    for (const key of [KEYS.text, KEYS.email, KEYS.url, KEYS.linkTarget]) {
      expect(resolvePhiFormFieldWidth(field(key)), key).toEqual(max(610));
    }
    for (const key of [KEYS.textarea, KEYS.list, KEYS.table, KEYS.tree, KEYS.upload, KEYS.display]) {
      expect(resolvePhiFormFieldWidth(field(key)), key).toEqual(max(PHI_LAYOUT.readingMax));
    }
    expect(resolvePhiFormFieldWidth(field(KEYS.time))).toEqual({ width: "144px" });
    expect(resolvePhiFormFieldWidth(field(KEYS.date))).toEqual({ width: "144px" });
    expect(resolvePhiFormFieldWidth(field(KEYS.datetime))).toEqual({ width: "233px" });
  });

  it("adds nothing to a Control that already has its own width, has none, or belongs to a Module", () => {
    for (const key of [
      KEYS.number, KEYS.storageSize, KEYS.money, KEYS.color, KEYS.segmented,
      KEYS.checkbox, KEYS.switch, KEYS.checkboxGroup, KEYS.flags, KEYS.hidden, KEYS.honeypot, KEYS.address,
      "@phis/ui/modules/example/form-field:custom",
    ]) {
      expect(resolvePhiFormFieldWidth(field(key)), key).toBeNull();
    }
  });
});

describe("a field's own width, `config.sizing`", () => {
  it("replaces the type's default: `fixed` is the width, `content` the Control's own between its bounds", () => {
    expect(resolvePhiFormFieldWidth(field(KEYS.text, { sizing: { mode: "fixed", width: 233 } }))).toEqual({ width: "233px" });
    expect(resolvePhiFormFieldWidth(field(KEYS.select, { sizing: { mode: "fixed", width: "20em" } }))).toEqual({ width: "20em" });
    expect(resolvePhiFormFieldWidth(field(KEYS.select, { sizing: { mode: "content", minWidth: 144, maxWidth: "50%" } })))
      .toEqual({ fitOptions: true, minWidth: "144px", maxWidth: "50%" });
    // `content` on a text is the text field as it is drawn: its row, held only by the bounds stated.
    expect(resolvePhiFormFieldWidth(field(KEYS.text, { sizing: { mode: "content" } }))).toEqual({});
    expect(resolvePhiFormFieldWidth(field(KEYS.textarea, { sizing: { maxWidth: 987 } }))).toEqual(max(987));
    // A Module's field type takes one as well.
    expect(resolvePhiFormFieldWidth(field("@phis/ui/modules/example/form-field:custom", { sizing: { mode: "fixed", width: 144 } })))
      .toEqual({ width: "144px" });
  });

  it("is read strictly: a wrong shape throws, and so does any width on a Control that has none", () => {
    expect(readPhiFormFieldSizing(field(KEYS.text))).toBeUndefined();
    expect(readPhiFormFieldSizing(field(KEYS.text, { sizing: { mode: "fixed", width: 377 } }))).toEqual({ mode: "fixed", width: 377 });
    for (const sizing of [
      "377px",
      { mode: "fill" },
      { mode: "fixed" },
      { mode: "fixed", width: "wide" },
      { mode: "content", maxWidth: "12 px" },
      { mode: "content", minWidth: true },
    ]) {
      expect(() => readPhiFormFieldSizing(field(KEYS.text, { sizing })), JSON.stringify(sizing)).toThrow(PhiConfigError);
    }
    expect(() => readPhiFormFieldSizing(field(KEYS.switch, { sizing: { mode: "fixed", width: 144 } }))).toThrow(PhiConfigError);
    expect(() => readPhiFormFieldSizing(field(KEYS.address, { sizing: { mode: "content" } }))).toThrow(PhiConfigError);
  });

  it("is checked where the Form is made, entry fields of a list included", () => {
    expect(checkPhiFormDescriptorFields({ fields: [field(KEYS.text, { sizing: { mode: "fixed", width: 377 } })] })).toEqual([]);
    expect(checkPhiFormDescriptorFields({ fields: [field(KEYS.text, { sizing: { mode: "fill" } })] })[0])
      .toMatch(/^Field "value": .*sizing\.mode/u);
    expect(checkPhiFormDescriptorFields({ fields: [field(KEYS.checkbox, { sizing: { mode: "content" } })] })[0])
      .toMatch(/^Field "value": .*no width/u);
    const list = field(KEYS.list, { columns: [{ field: "label" }], sizing: { mode: "content", maxWidth: 987 } }, {
      fields: [{ ...field(KEYS.text, { sizing: { mode: "fixed" } }), key: "label" }],
    });
    expect(checkPhiFormDescriptorFields({ fields: [list] })).toEqual([
      expect.stringMatching(/^Field "value\.label": .*sizing\.width/u),
    ]);
  });
});
