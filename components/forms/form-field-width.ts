import type { PhiFormFieldDescriptor } from "@phis/contracts/forms";

import { PHI_LAYOUT } from "../../theme/phi-tokens";
import type { PhiCssLength } from "../../types/length";
import type { PhiControlSizing } from "../../types/table-widget";
import { PhiConfigError } from "../widgets/config/strict-config-reader";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";

/*
 * How wide a field's Control stands in its row (FORMS.md, "Control widths", which has the table).
 *
 * A Control that fills its column says nothing about what it holds: a Yes/No select ran 500 pixels in a
 * Settings Form. So each field type has a default by what it holds -- a choice from a list as wide as its
 * options, a phone number 233, a short text 377, a text, an e-mail address or a password 610, what runs over lines the reading measure, a number or a picker
 * its own width -- and a field may state its own in `sizing` (`PhiControlSizing`, the shape a Table
 * filter takes). A maximum and not a width, applied only where the Form has room for labels beside its
 * fields (`.phi-form-control-width`, `styles/layout.css`): a narrow Form's Controls still fill their row.
 */

/** What the Form draws around a field's Control: CSS lengths, each absent where it says nothing. */
export type PhiFormFieldWidth = {
  /** The Control's width. Absent, it fills its column up to `maxWidth`. */
  width?: string;
  minWidth?: string;
  maxWidth?: string;
  /** The width is a select's own: its widest option and its placeholder (`usePhiSelectContentWidth`). */
  fitOptions?: true;
};

const KEYS = PHI_FORM_FIELD_PROVIDER_KEYS;

/** The field types whose Control has no width to give: what they are drawn as is their whole size. */
const PHI_FORM_FIELD_TYPES_WITHOUT_WIDTH: ReadonlySet<string> = new Set([
  KEYS.checkbox,
  KEYS.switch,
  KEYS.checkboxGroup,
  KEYS.flags,
  KEYS.hidden,
  KEYS.honeypot,
  // As wide as its words and icon, like the Form's own submit.
  KEYS.button,
  // Its parts are rows of the Form's own tracks (`PhiFormFieldParts`); a width would pull them off them.
  KEYS.address,
]);

/** The single choices from a list, as wide as their widest option; a multi-select holds a growing list of tags and is not fitted. */
const PHI_FORM_FITTED_FIELD_TYPES: ReadonlySet<string> = new Set([KEYS.select]);

/*
 * Each type's default maximum, in pixels; a type not named keeps its Control's own width. A select not
 * fitted to its options holds a typed text, and several typed values stand side by side as tags.
 */
/*
 * The step after `numberControlMax` on the sequence the layout widths are taken from: a date and a time
 * with its seconds ("2026-12-09 14:30:00", the picker's own format), and the short typed values -- a phone
 * number (owner, 2026-12-10). A password was in this step until 2026-12-16: it stood narrower than the e-mail above it on the Login Form.
 */
const PHI_SHORT_CONTROL_MAX = 233;

const PHI_FORM_FIELD_DEFAULT_MAX_WIDTH: ReadonlyMap<string, number> = new Map(([
  // A select that cannot be measured stops where a fitted one does (owner, 2026-12-17).
  [PHI_SHORT_CONTROL_MAX, [KEYS.tel, KEYS.select]],
  [PHI_LAYOUT.contentMaxNarrow, [KEYS.country, KEYS.cascader, KEYS.slider, KEYS.dimension]],
  // A password stands as wide as the e-mail or text above it (owner, 2026-12-16). An e-mail address runs as long as a text: "first.last@company.example" no longer fits 233 (owner, 2026-12-10).
  [PHI_LAYOUT.contentMax, [KEYS.text, KEYS.email, KEYS.password, KEYS.url, KEYS.linkTarget]],
  [PHI_LAYOUT.readingMax, [KEYS.textarea, KEYS.list, KEYS.table, KEYS.tree, KEYS.upload, KEYS.display]],
] as const).flatMap(([max, keys]) => keys.map((key): [string, number] => [key, max])));

/*
 * The pickers fill their box (`style.width: 100%`), so a maximum would leave their width to whatever the
 * box shrinks to; they are given theirs: a day or an hour as wide as a number, a datetime 233.
 */
const PHI_FORM_PICKER_FIELD_WIDTH: ReadonlyMap<string, number> = new Map([
  [KEYS.time, PHI_LAYOUT.numberControlMax],
  [KEYS.date, PHI_LAYOUT.numberControlMax],
  [KEYS.datetime, PHI_SHORT_CONTROL_MAX],
]);

function formatLength(length: PhiCssLength | number) {
  return typeof length === "number" ? `${length}px` : length;
}

/**
 * A field's own width, `sizing`, or `undefined` where it states none. The shape is checked where the
 * descriptor is parsed (`@phis/contracts/forms`); this throws a `PhiConfigError` for any sizing on a field
 * whose Control has no width.
 */
export function readPhiFormFieldSizing(
  field: Pick<PhiFormFieldDescriptor, "fieldProviderKey" | "sizing">,
): PhiControlSizing | undefined {
  const sizing = field.sizing;
  if (sizing !== undefined && PHI_FORM_FIELD_TYPES_WITHOUT_WIDTH.has(field.fieldProviderKey)) {
    throw new PhiConfigError("sizing", "nothing: this field's Control has no width to set", sizing);
  }
  return sizing;
}

/** The width a field's Control is drawn at, or `null` where the Form adds nothing to the Control's own. */
export function resolvePhiFormFieldWidth(
  field: Pick<PhiFormFieldDescriptor, "fieldProviderKey" | "sizing" | "config" | "optionsProvider">,
): PhiFormFieldWidth | null {
  const sizing = readPhiFormFieldSizing(field);
  /*
   * A Provider that answers a search on the server (`loadMode: "server"`) has no list to measure before
   * the typing, and its answers narrow with every letter: such a select is not fitted to its options.
   */
  const searched = field.optionsProvider?.search?.enabled === true && field.optionsProvider.loadMode === "server";
  const fitted = PHI_FORM_FITTED_FIELD_TYPES.has(field.fieldProviderKey)
    && field.config?.allowCustom !== true
    && !searched;
  if (sizing?.mode === "fixed") return { width: formatLength(sizing.width) };
  if (sizing) {
    return {
      ...(fitted ? { fitOptions: true as const } : {}),
      ...(sizing.minWidth === undefined ? {} : { minWidth: formatLength(sizing.minWidth) }),
      ...(sizing.maxWidth === undefined ? {} : { maxWidth: formatLength(sizing.maxWidth) }),
    };
  }
  if (fitted) return { fitOptions: true };
  const picker = PHI_FORM_PICKER_FIELD_WIDTH.get(field.fieldProviderKey);
  if (picker !== undefined) return { width: formatLength(picker) };
  // A multi-select starts where a select stops and grows with its tags up to the text width (owner, 2026-12-17).
  if (field.fieldProviderKey === KEYS.multiSelect) {
    return { minWidth: formatLength(PHI_SHORT_CONTROL_MAX), maxWidth: formatLength(PHI_LAYOUT.contentMax) };
  }
  const max = PHI_FORM_FIELD_DEFAULT_MAX_WIDTH.get(field.fieldProviderKey);
  return max === undefined ? null : { maxWidth: formatLength(max) };
}
