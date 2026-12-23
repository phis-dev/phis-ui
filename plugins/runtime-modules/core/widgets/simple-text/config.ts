import { PHI_RECORD_TEXT_FIELD_KINDS } from "../../../../../constants/record-field-kinds";
import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import { readPhiTextSource, type PhiTextSource } from "../../../../../helpers/text-source";
import { PHI_SIMPLE_TEXT_MARKS, type PhiSimpleTextMark } from "../../../../../types/core-widget-placements";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import { PHI_RENDERABLE_BLOCK_GEOMETRY_FIELDS } from "../../../../../helpers/renderable-block-plugin-fields";
import { readPhiLinkTarget, type PhiLinkTarget } from "../../../../../types/references";
import type { PhiCmsResolvedContent, PhiCmsWidgetPlugin } from "../../../../../types";
import type { PhiWidgetFontFamilyKey, PhiWidgetFontSizeKey } from "../../../../../types/site-theme";
import {
  readRenderableBlockConfig,
  readString,
  type PhiCmsWidgetConfigBase,
} from "../../../../../components/widgets/config/parser-primitives";
import {
  PHI_WIDGET_FONT_FAMILY_OPTIONS,
  readPhiWidgetFontFamily,
} from "../../../../../components/widgets/helpers/font-family";
import {
  PHI_WIDGET_FONT_SIZE_OPTIONS,
  readPhiWidgetFontSize,
} from "../../../../../components/widgets/helpers/font-size";
import {
  PHI_LETTER_SPACING_FIELD_OPTIONS,
  PHI_TEXT_TRANSFORM_FIELD_OPTIONS,
  readPhiLetterSpacingStep,
  readPhiTextTransform,
  type PhiLetterSpacingStep,
  type PhiTextTransform,
} from "../../../../../components/widgets/config/text-case-vocabulary";
import {
  PHI_TEXT_TONE_FIELD_OPTIONS,
  readPhiTextTone,
  type PhiTextTone,
} from "../../../../../components/widgets/config/text-tone";

function readSimpleTextMarks(value: unknown): PhiSimpleTextMark[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  return PHI_SIMPLE_TEXT_MARKS.filter((mark) => value.includes(mark));
}

export type PhiCmsSimpleTextWidgetConfig = PhiCmsWidgetConfigBase & {
  text?: string;
  /**
   * Where the text leads, as every Control that leads somewhere keeps it: a Page by identity, an address
   * elsewhere as a URL with its own new-tab choice (`REFERENCES.md`). A text box for a path was what this
   * Widget had before, and the paths typed into it went stale the moment their Page moved.
   */
  linkTarget?: PhiLinkTarget;
  /** A link field of the page record that is where the text leads instead of `linkTarget`. */
  linkRecordField?: string;
  icon?: string;
  color?: string;
  fontFamily?: PhiWidgetFontFamilyKey;
  fontSize?: PhiWidgetFontSizeKey;
  tone?: PhiTextTone;
  marks?: PhiSimpleTextMark[];
  /** Capitals for a label (`text-case-vocabulary.ts`); absent, as written. */
  textTransform?: PhiTextTransform;
  /** A spacing step for a label in capitals; absent, normal. */
  letterSpacing?: PhiLetterSpacingStep;
  /** `"preset"` while the words are a Preset's and translated globally (`helpers/text-source.ts`). */
  textSource?: PhiTextSource;
  /** A text, number or date field of the page record to show instead of the Widget's own text. */
  recordField?: string;
};

function parsePhiCmsSimpleTextWidgetConfig(
  config: Record<string, unknown>,
): PhiCmsSimpleTextWidgetConfig {
  const renderableBlockConfig = readRenderableBlockConfig(config);

  return {
    ...renderableBlockConfig,
    text: readString(config.text),
    linkTarget: readPhiLinkTarget(config.linkTarget) ?? undefined,
    linkRecordField: readString(config.linkRecordField),
    icon: readString(config.icon),
    color: readString(config.color),
    fontFamily: readPhiWidgetFontFamily(config.fontFamily),
    fontSize: readPhiWidgetFontSize(config.fontSize),
    tone: readPhiTextTone(config.tone),
    marks: readSimpleTextMarks(config.marks),
    textTransform: readPhiTextTransform(config.textTransform),
    letterSpacing: readPhiLetterSpacingStep(config.letterSpacing),
    textSource: readPhiTextSource(config.textSource),
    recordField: readString(config.recordField),
  };
}

export type PhiSimpleTextWidgetRenderableConfig = PhiCmsSimpleTextWidgetConfig & {
  label?: string;
  resolvedContent?: PhiCmsResolvedContent | null;
};

export const PHI_SIMPLE_TEXT_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("simple-text"),
  typeKey: "simple-text",
  translatesOwnText: true,
  slotSizePolicy: "intrinsic",
  title: "Simple Text",
  category: "content",
  description: "Plain text or a single link with optional icon and text styling.",
  iconFamily: "basic",
  contentBinding: {
    storage: "text",
    sourceField: "text",
    translatable: true,
    recordField: "recordField",
  },
  fields: [
    ...PHI_RENDERABLE_BLOCK_GEOMETRY_FIELDS,
    /*
     * No `text` field: the words are written on the canvas, as a Card's and a Markdown's are. The Widget
     * translates them itself (`translatesOwnText`), so nothing reads the field list to find them.
     */
    {
      key: "recordField",
      type: "record-field",
      heading: "Text",
      label: "Record",
      description: "Shows a field of the record this page is about instead of the text. The text stands in where the page has no record.",
      kinds: PHI_RECORD_TEXT_FIELD_KINDS,
    },
    { key: "icon", type: "icon", label: "Icon", editorPlacement: "toolbar" },
    { key: "color", type: "color", label: "Color", mode: "single", editorPlacement: "toolbar" },
    {
      key: "fontFamily",
      type: "choice",
      label: "Font Family",
      editorPlacement: "toolbar",
      options: [...PHI_WIDGET_FONT_FAMILY_OPTIONS],
    },
    {
      key: "fontSize",
      type: "choice",
      label: "Font Size",
      editorPlacement: "toolbar",
      options: [...PHI_WIDGET_FONT_SIZE_OPTIONS],
    },
    /*
     * A tone and a colour of the author's own exclude each other: the colour is what draws while both
     * are set, so choosing a tone takes the colour away, and the toolbar's colour takes the tone away
     * (`editor.tsx`). The field is declared twice, each shown in one of the two states, because that is
     * what the choice vocabulary can say without a property of its own: while a colour is set the select
     * reads "Custom" -- its empty line, never stored -- and picking a tone from there clears the colour.
     */
    {
      key: "tone",
      type: "choice",
      label: "Tone",
      visibleWhen: { field: "color", equals: null },
      emptyOption: { value: "default", label: "Default" },
      emptyValue: undefined,
      options: [...PHI_TEXT_TONE_FIELD_OPTIONS],
    },
    {
      key: "tone",
      type: "choice",
      label: "Tone",
      visibleWhen: { field: "color", notEquals: null },
      emptyOption: { value: "custom", label: "Custom" },
      emptyValue: undefined,
      options: [...PHI_TEXT_TONE_FIELD_OPTIONS],
      patchOnChange: { color: undefined },
    },
    {
      key: "textTransform",
      type: "choice",
      label: "Case",
      options: [...PHI_TEXT_TRANSFORM_FIELD_OPTIONS],
    },
    {
      key: "letterSpacing",
      type: "choice",
      label: "Letter Spacing",
      options: [...PHI_LETTER_SPACING_FIELD_OPTIONS],
    },
    { key: "marks", type: "string", label: "Marks", editorPlacement: "toolbar" },
    { key: "linkTarget", type: "link-target", heading: "Link target", label: "Link target" },
    {
      key: "linkRecordField",
      type: "record-field",
      label: "Link from record",
      description: "Leads where a field of the record this page is about leads, instead of the target above.",
      kinds: ["link"],
    },
  ],
  defaultConfig: {
    /*
     * No size: the `intrinsic` slot policy already draws a text as wide as its content
     * (`slot-size-policy.ts`), and a *stated* size means something else -- it fixes the axis and takes
     * the child out of its Layout's hands. The cap is the one thing worth saying, and it says only
     * "never wider than the slot".
     */
    maxSize: {
      width: "100%",
    },
  },
  parseConfig: parsePhiCmsSimpleTextWidgetConfig,
  // A new node starts with words: the text is stored as content, and empty content cannot be saved.
  creationConfig: { maxSize: { width: "100%" }, text: "Text" },
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiCmsSimpleTextWidgetConfig>,
  | "translatesOwnText"
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "slotSizePolicy"
  | "title"
  | "description"
  | "category"
  | "iconFamily"
  | "runtimeSignals"
  | "contentBinding"
  | "fields"
  | "defaultConfig"
  | "creationConfig"
  | "parseConfig"
>;

export function resolvePhiSimpleTextWidgetText(
  config: PhiSimpleTextWidgetRenderableConfig | undefined,
  options?: {
    preferSource?: boolean;
    preferConfigText?: boolean;
  },
  fallbackText = "Text",
) {
  if (options?.preferConfigText && typeof config?.text === "string" && config.text.trim().length > 0) {
    return config.text;
  }

  const resolvedField = config?.resolvedContent?.textFields.text;
  if (resolvedField) {
    return options?.preferSource ? resolvedField.source : resolvedField.value;
  }

  return config?.text ?? config?.label ?? fallbackText;
}

export const PHI_SIMPLE_TEXT_WIDGET_PLUGIN_TYPE = PhiCmsWidgetType.SimpleText;

/**
 * The patch the toolbar's colour writes: a colour of the author's own replaces the tone, because the two
 * exclude each other and the colour is what would draw. Taking the colour away leaves the default tone.
 */
export function applyPhiSimpleTextColor(color: string | null | undefined): Pick<PhiCmsSimpleTextWidgetConfig, "color" | "tone"> {
  return color ? { color, tone: undefined } : { color: undefined };
}
