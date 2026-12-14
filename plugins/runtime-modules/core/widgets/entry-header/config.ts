import { PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS } from "../../../../../constants/core-data-provider-keys";
import { isPhiRecord } from "../../../../../helpers/is-record";
import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { readPhiContentEntryRecordBinding } from "../../../../../helpers/content-entry-record-binding";
import type { PhiRuntimeDataProviderBinding } from "../../../../../types/runtime-data-provider";
import {
  phiContentEntryPartOptions,
  PhiContentEntryPart,
  readPhiContentEntryParts,
} from "../../../../../constants/content-entry-parts";
import {
  readRenderableBlockConfig,
  type PhiCmsWidgetConfigBase,
} from "../../../../../components/widgets/config/parser-primitives";

/** Everything about an entry that is not its text: the parts a header can show. */
const PHI_ENTRY_HEADER_PARTS = PhiContentEntryPart.Title | PhiContentEntryPart.Subtitle
  | PhiContentEntryPart.Date | PhiContentEntryPart.Author | PhiContentEntryPart.Avatar
  | PhiContentEntryPart.Category | PhiContentEntryPart.Tags;

/** An article's opening: what it is filed under, its title and teaser, who wrote it and when. */
const PHI_ENTRY_HEADER_DEFAULT_PARTS = PhiContentEntryPart.Title | PhiContentEntryPart.Subtitle
  | PhiContentEntryPart.Date | PhiContentEntryPart.Author | PhiContentEntryPart.Avatar
  | PhiContentEntryPart.Category;

export type PhiEntryHeaderWidgetConfig = PhiCmsWidgetConfigBase & {
  /**
   * The entry, as a record binding (`types/record-provider.ts`): the content entry Provider with the kind
   * and address. A detail route's tree writes the route's slug into it; a Site's own Page names one entry.
   */
  entry: PhiRuntimeDataProviderBinding;
  /** Which parts show (`constants/content-entry-parts.ts`). */
  show: number;
  align: "start" | "center";
};

export function normalizePhiEntryHeaderWidgetConfig(config: unknown): PhiEntryHeaderWidgetConfig {
  const raw = isPhiRecord(config) ? (config as Record<string, unknown>) : {};
  return {
    ...readRenderableBlockConfig(raw),
    entry: readPhiContentEntryRecordBinding(raw.entry),
    show: readPhiContentEntryParts(raw.show, PHI_ENTRY_HEADER_PARTS, PHI_ENTRY_HEADER_DEFAULT_PARTS),
    align: raw.align === "center" ? "center" : "start",
  };
}

export const PHI_ENTRY_HEADER_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("entry-header"),
  typeKey: "entry-header",
  title: "Entry header",
  description: "The opening of one published entry: category, title, subtitle, author and date.",
  category: "content",
  tags: ["news", "blog", "content", "detail", "header", "author"],
  icon: "antd:profile",
  slotSizePolicy: "fill-inline",
  fields: [
    {
      key: "entry",
      type: "data-provider",
      providerKind: "record",
      providerKey: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.contentEntry,
      label: "Entry",
    },
    { key: "show", type: "flags", label: "Show", options: phiContentEntryPartOptions(PHI_ENTRY_HEADER_PARTS) },
    {
      key: "align",
      type: "choice",
      label: "Alignment",
      options: [{ value: "start", label: "Start" }, { value: "center", label: "Centre" }],
    },
  ],
  defaultConfig: normalizePhiEntryHeaderWidgetConfig(null),
  parseConfig: (config: Record<string, unknown>) => normalizePhiEntryHeaderWidgetConfig(config),
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiEntryHeaderWidgetConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "title"
  | "description"
  | "category"
  | "tags"
  | "icon"
  | "slotSizePolicy"
  | "fields"
  | "defaultConfig"
  | "parseConfig"
>;
