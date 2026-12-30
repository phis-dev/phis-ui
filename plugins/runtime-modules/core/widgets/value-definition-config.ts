/*
 * How a stored value is drawn, as a Table column and a Record field both say it (TABLES.md): the
 * renderer, the Tag it may be, what its values are called and who names them. Read strictly.
 */
import { parsePhiControlOptionsProviderConfig } from "../../../../components/controls/phi-control-options";
import type { PhiConfigReader } from "../../../../components/widgets/config/strict-config-reader";
import { isPhiRecord } from "../../../../helpers/is-record";
import type { PhiCmsConfigField } from "../../../../types/cms-plugins";
import {
  PHI_TABLE_TAG_COLORS,
  type PhiTableActionTextValue,
  type PhiTableTagColor,
  type PhiTableValueRenderer,
} from "../../../../types/table-widget";

export const PHI_VALUE_RENDERERS = [
  "text", "email", "date", "datetime", "badge", "tags", "link", "code", "json", "switch", "checkbox", "icon",
  "image", "money", "interval",
] as const satisfies readonly PhiTableValueRenderer[];

/** The renderers as the Inspector offers them. */
export const PHI_VALUE_RENDERER_OPTIONS = [
  { value: "text", label: "Text" },
  { value: "email", label: "Email" },
  { value: "date", label: "Date" },
  { value: "datetime", label: "Date & Time" },
  { value: "badge", label: "Badge" },
  { value: "tags", label: "Tags" },
  { value: "link", label: "Link" },
  { value: "code", label: "Code" },
  { value: "json", label: "JSON" },
  { value: "switch", label: "Switch" },
  { value: "checkbox", label: "Checkbox" },
  { value: "icon", label: "Icon" },
  { value: "image", label: "Image" },
  { value: "money", label: "Money" },
  { value: "interval", label: "Interval" },
] satisfies { value: (typeof PHI_VALUE_RENDERERS)[number]; label: string }[];

export const PHI_TAG_VARIANT_OPTIONS = [
  { value: "outlined", label: "Outlined" },
  { value: "filled", label: "Filled" },
  { value: "solid", label: "Solid color" },
];

/** `%2` to `%9`: what one sentence can name besides `%1`. */
const PHI_ACTION_TEXT_VALUES_MAX = 8;

/** An action's `textValues` as the Inspector offers them, for a Table row action and a Record action. */
export const PHI_ACTION_TEXT_VALUES_CONFIG_FIELD = {
  key: "textValues",
  type: "collection",
  label: "Values for the Texts",
  description: "Values of the row that the texts below may name: %1 is the row's identity, the first value here %2, the next %3.",
  itemKeyField: "fieldKey",
  itemLabelField: "fieldKey",
  addLabel: "Add value",
  emptyLabel: "No values",
  maxItems: PHI_ACTION_TEXT_VALUES_MAX,
  defaultItem: { fieldKey: "field" },
  itemFields: [
    { key: "fieldKey", type: "string", label: "Provider Field", required: true },
    { key: "renderer", type: "choice", label: "Renderer", options: [
      { value: "text", label: "Text" },
      { value: "date", label: "Date" },
      { value: "datetime", label: "Date and time" },
      { value: "money", label: "Money" },
    ] },
    { key: "emptyText", type: "string", label: "Empty Text" },
  ],
} satisfies PhiCmsConfigField;

export function readPhiActionTextValues(reader: PhiConfigReader): PhiTableActionTextValue[] | undefined {
  const textValues = reader.list("textValues", (valueReader) => ({
    fieldKey: valueReader.string("fieldKey") ?? valueReader.fail("fieldKey", "a text"),
    renderer: valueReader.oneOf("renderer", ["text", "date", "datetime", "money"] as const),
    emptyText: valueReader.string("emptyText"),
  }));
  return textValues && textValues.length > PHI_ACTION_TEXT_VALUES_MAX
    ? reader.fail("textValues", `at most ${PHI_ACTION_TEXT_VALUES_MAX} values (%2 to %9)`)
    : textValues;
}

function readTagColor(value: unknown): PhiTableTagColor | undefined {
  if (typeof value === "string" && (PHI_TABLE_TAG_COLORS as readonly string[]).includes(value)) {
    return value as PhiTableTagColor;
  }
  if (!isPhiRecord(value) || value.kind !== "custom") return undefined;
  return typeof value.value === "string" && value.value.trim()
    ? { kind: "custom", value: value.value }
    : undefined;
}

/** What a stored value is called and which colour its Tag is. */
export function readPhiValueMaps(reader: PhiConfigReader) {
  const valueMap = reader.object("valueMap", (mapReader) => Object.fromEntries(
    Object.keys(mapReader.record).map((key) => [key, mapReader.string(key) ?? ""]),
  ));
  const tagColorMap = reader.object("tagColorMap", (mapReader) => Object.fromEntries(
    Object.keys(mapReader.record).map((key) => [
      key,
      mapReader.value(key, "a tag colour", readTagColor) ?? mapReader.fail(key, "a tag colour"),
    ]),
  ));
  return { valueMap, tagColorMap };
}

export function readPhiValueLabelsProvider(reader: PhiConfigReader) {
  return reader.value(
    "valueLabelsProvider",
    "an options provider",
    (value) => parsePhiControlOptionsProviderConfig(value) ?? undefined,
  );
}

/** Every entry naming a `valueLabelsProvider` names the same one: the Widget asks it once for all of them. */
export function readPhiEntriesWithOneLabelsProvider<T extends { valueLabelsProvider?: { providerKey: string } }>(
  entries: T[],
  reader: PhiConfigReader,
  key: string,
) {
  const providerKeys = new Set(entries.flatMap((entry) =>
    entry.valueLabelsProvider ? [entry.valueLabelsProvider.providerKey] : []));
  if (providerKeys.size > 1) reader.fail(key, `${key} that name one valueLabelsProvider between them`);
  return entries;
}
