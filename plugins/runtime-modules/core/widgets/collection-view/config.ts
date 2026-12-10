import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import {
  PHI_CARD_BADGE_STYLES,
  PHI_CARD_HOVER_EFFECTS,
  PHI_CARD_VARIANTS,
  readPhiCardBillingPeriod,
} from "../../../../../components/widgets/shared/card-vocabulary";
import { readPhiButtonVariant } from "../../../../../components/widgets/config/button-variant";
import { readPhiThemeGradientKey } from "../../../../../theme/phi-theme-gradients";
import { readPhiSurface } from "../../../../../types/surface";
import type {
  PhiCmsCollectionCardPresentation,
  PhiCmsCollectionFilterPresentation,
  PhiCmsCollectionToolbarActionPresentation,
  PhiCmsCollectionViewMode,
} from "../../../../../types/core-widget-placements";
import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import type { PhiControlSize } from "../../../../../types/control";
import type {
  PhiCollectionProviderQuery,
  PhiCollectionProviderQueryValue,
} from "../../../../../types/collection-provider";
import { readPhiProviderResourceSource } from "../../../../../types/runtime-data-provider";
import type { PhiCmsWidgetPlugin } from "../../../../../types/cms-plugins";
import { PHI_SIGNAL_VALUE_SCHEMAS, readPhiSignalRouteSet } from "../../../../../types/signals";
import { resolvePhiAssetControllerRouteRequirements } from "../../../../../components/media/asset-controller-requirement";
import { isPhiNamespacedRuntimeKey } from "../../../../../types/runtime-data-provider";
import { PHI_AUTHORING_OPTION_PROVIDER_KEYS } from "../../../../../constants/authoring-option-provider-keys";
import { readPhiLengthValue } from "../../../../../types/length";
import { readBoolean, readNumber, readNumberList, readString, type PhiCmsWidgetConfigBase } from "../../../../../components/widgets/config/parser-primitives";
import { isPhiRecord } from "../../../../../helpers/is-record";
import { PhiMediaKind } from "../../../../../constants/media";
import { isPhiMediaFolderPathTemplate } from "../../../../../components/media/media-folder-name-path";
import { createPhiConfigReader } from "../../../../../components/widgets/config/strict-config-reader";
import type { PhiCmsCollectionViewWidgetConfig } from "../../../../../types/collection-view-widget";

export type PhiCmsAssetPreviewGridWidgetConfig = PhiCmsWidgetConfigBase & {
  emptyDescription?: string;
};

function readCardPresentation(value: unknown): PhiCmsCollectionCardPresentation | undefined {
  if (!isPhiRecord(value)) {
    return undefined;
  }
  const variant = readString(value.variant);
  const hoverEffect = readString(value.hoverEffect);
  const badgeStyle = readString(value.badgeStyle);
  return {
    eyebrow: readString(value.eyebrow),
    title: readString(value.title),
    subtitle: readString(value.subtitle),
    description: readString(value.description),
    meta: readString(value.meta),
    imageUrl: readString(value.imageUrl),
    icon: readString(value.icon),
    value: readString(value.value),
    href: readString(value.href),
    actionLabel: readString(value.actionLabel),
    actionHref: readString(value.actionHref),
    variant: PHI_CARD_VARIANTS.find((candidate) => candidate === variant),
    body: value.body === "text" || value.body === "stat" || value.body === "plan" ? value.body : undefined,
    highlight: readString(value.highlight),
    badge: readString(value.badge),
    price: readString(value.price),
    pricePeriod: readString(value.pricePeriod),
    priceYearly: readString(value.priceYearly),
    pricePeriodYearly: readString(value.pricePeriodYearly),
    priceDescription: readString(value.priceDescription),
    priceDescriptionYearly: readString(value.priceDescriptionYearly),
    features: readString(value.features),
    billingPeriod: readPhiCardBillingPeriod(value.billingPeriod),
    // How every card is set, in the Card Widget's words (`card/config.ts`).
    surface: readPhiSurface(value.surface) ?? undefined,
    hoverEffect: PHI_CARD_HOVER_EFFECTS.find((candidate) => candidate === hoverEffect),
    badgeStyle: PHI_CARD_BADGE_STYLES.find((candidate) => candidate === badgeStyle),
    badgeGradient: readPhiThemeGradientKey(value.badgeGradient),
    actionVariant: readPhiButtonVariant(value.actionVariant),
    actionGradient: readPhiThemeGradientKey(value.actionGradient),
  };
}

function readMode(value: unknown): PhiCmsCollectionViewMode {
  return value === "masonry" || value === "stack" ? value : "grid";
}

function readControlSize(value: unknown): PhiControlSize | undefined {
  return value === "small" || value === "medium" || value === "large" ? value : undefined;
}

function readFilters(value: unknown): PhiCmsCollectionFilterPresentation[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isPhiRecord(entry)) return [];
    const key = readString(entry.key);
    const control = entry.control === "multi-select" || entry.control === "cascader" ? entry.control : "select";
    return key ? [{
      key,
      control,
      placeholder: readString(entry.placeholder),
      width: readPhiLengthValue(entry.width) ?? undefined,
      minWidth: readPhiLengthValue(entry.minWidth) ?? undefined,
      actions: readToolbarActions(entry.actions),
    }] : [];
  });
}

function readToolbarActions(value: unknown): PhiCmsCollectionToolbarActionPresentation[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isPhiRecord(entry)) return [];
    const key = readString(entry.key);
    if (!key) return [];
    return [{
      key,
      label: readString(entry.label),
      description: readString(entry.description),
      icon: readString(entry.icon),
      display: entry.display === "label" || entry.display === "icon-label" ? entry.display : "icon",
      mode: entry.mode === "primary" || entry.mode === "danger" ? entry.mode : "normal",
    }];
  });
}

const MEDIA_KINDS = Object.values(PhiMediaKind);

/*
 * The Media renderer's settings (`features.media`), read strictly: a path whose braces open no
 * placeholder or a kind the Media library does not know is a `PhiConfigError` naming the key, never a default put in its place -- a broken placeholder would
 * become a Folder named after it.
 */
function readMediaFeatures(value: Record<string, unknown>): NonNullable<PhiCmsCollectionViewWidgetConfig["features"]["media"]> {
  const reader = createPhiConfigReader(value, "features.media");
  const folderPath = reader.value(
    "folderPath",
    "a Folder path whose placeholders read {key}",
    (entry) => typeof entry === "string" && isPhiMediaFolderPathTemplate(entry) ? entry.trim() : undefined,
  );
  const mediaType = reader.oneOf("mediaType", MEDIA_KINDS);
  return {
    ...(folderPath ? { folderPath } : {}),
    ...(mediaType ? { mediaType } : {}),
  };
}

/* Choosing an item (`features.selection`), read strictly: a mode the renderer does not know is a `PhiConfigError`. */
function readSelectionFeatures(value: Record<string, unknown>): NonNullable<PhiCmsCollectionViewWidgetConfig["features"]["selection"]> {
  const reader = createPhiConfigReader(value, "features.selection");
  const mode = reader.oneOf("mode", ["single"] as const);
  return { mode: mode ?? reader.fail("mode", "single") };
}

function readInitialQuery(value: unknown): PhiCollectionProviderQuery | undefined {
  if (!isPhiRecord(value)) return undefined;
  const page = readNumber(value.page);
  const pageSize = readNumber(value.pageSize);
  return {
    page: page && page > 0 ? page : undefined,
    pageSize: pageSize && pageSize > 0 ? pageSize : undefined,
    search: readString(value.search),
    sortKey: readString(value.sortKey),
    sortOrder: value.sortOrder === "ascending" || value.sortOrder === "descending" ? value.sortOrder : undefined,
    filters: isPhiRecord(value.filters)
      ? Object.fromEntries(Object.entries(value.filters).filter((entry): entry is [string, PhiCollectionProviderQueryValue] => {
          const filterValue = entry[1];
          return filterValue == null || typeof filterValue === "string" || typeof filterValue === "number" ||
            typeof filterValue === "boolean" ||
            (Array.isArray(filterValue) && filterValue.every((item) => typeof item === "string" || typeof item === "number"));
        }))
      : undefined,
  };
}

function normalizePhiCmsCollectionViewWidgetConfig(config: unknown): PhiCmsCollectionViewWidgetConfig {
  const raw = isPhiRecord(config) ? config : {};
  const presentation = isPhiRecord(raw.presentation) ? raw.presentation : {};
  const features = isPhiRecord(raw.features) ? raw.features : {};
  const tools = isPhiRecord(features.tools) ? features.tools : {};
  const search = isPhiRecord(features.search) ? features.search : null;
  const actions = isPhiRecord(features.actions) ? features.actions : {};
  const pagination = isPhiRecord(features.pagination) ? features.pagination : null;
  const reorder = isPhiRecord(features.reorder) ? features.reorder : null;
  const media = isPhiRecord(features.media) ? features.media : null;
  const selection = isPhiRecord(features.selection) ? features.selection : null;
  return {
    presentation: {
      title: readString(presentation.title),
      description: readString(presentation.description),
      card: readCardPresentation(presentation.card),
      mode: readMode(presentation.mode),
      gap: readPhiLengthValue(presentation.gap) ?? undefined,
      minColumnWidth: readPhiLengthValue(presentation.minColumnWidth) ?? undefined,
      emptyDescription: readString(presentation.emptyDescription),
      controlSize: readControlSize(presentation.controlSize) ?? "small",
      labels: isPhiRecord(presentation.labels) ? presentation.labels : undefined,
    },
    features: {
      tools: {
        mode: tools.mode === "external" ? "external" : "self-contained",
        reload: readBoolean(tools.reload) ?? false,
        reset: readBoolean(tools.reset) ?? false,
      },
      search: search ? {
        enabled: readBoolean(search.enabled) ?? true,
        placeholder: readString(search.placeholder),
        minWidth: readPhiLengthValue(search.minWidth) ?? undefined,
      } : undefined,
      filters: readFilters(features.filters),
      actions: { toolbar: readToolbarActions(actions.toolbar) },
      reorder: reorder ? {
        enabled: readBoolean(reorder.enabled) ?? false,
        actionKey: readString(reorder.actionKey)?.trim() || undefined,
      } : undefined,
      media: media ? readMediaFeatures(media) : undefined,
      selection: selection ? readSelectionFeatures(selection) : undefined,
      pagination: pagination ? {
        enabled: readBoolean(pagination.enabled) ?? true,
        pageSize: readNumber(pagination.pageSize),
        pageSizes: readNumberList(pagination.pageSizes),
        compact: readBoolean(pagination.compact) ?? true,
      } : undefined,
    },
    initialQuery: readInitialQuery(raw.initialQuery),
    source: readPhiProviderResourceSource(raw.source),
    itemRendererKey: isPhiNamespacedRuntimeKey(raw.itemRendererKey) ? raw.itemRendererKey : null,
    signalRoutes: readPhiSignalRouteSet(raw.signalRoutes),
  };
}

function parsePhiCmsCollectionViewWidgetConfig(
  config: Record<string, unknown>,
): PhiCmsCollectionViewWidgetConfig {
  return normalizePhiCmsCollectionViewWidgetConfig(config);
}

export const PHI_COLLECTION_VIEW_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("collection-view"),
  typeKey: "collection-view",
  /*
   * The Media collection is drawn here (`asset-binding.tsx`), and where its placement sends a selection
   * or an action to the Asset Controller, that Controller is mounted with it -- it mounts on demand. A
   * collection that only lists asks for nothing.
   */
  requiredRuntimeControllers: ({ config }) => resolvePhiAssetControllerRouteRequirements(config.signalRoutes),
  title: "Collection View",
  description: "Provider-backed visual collection with generic tools and pagination.",
  category: "data",
  iconFamily: "content",
  slotSizePolicy: "fill-inline",
  runtimeSignals: {
    emits: [
      // Not a schema of its own: this Widget shows whichever provider is bound to it, so the name a
      // selection travels under is the bound resource's to declare. Core naming one here is how every
      // collection, of every provider, used to announce itself as a media asset.
      { id: "selection", action: "change", valueType: "json", valueSchemaFrom: "data-source" },
      { id: "actionActivate", action: "activate", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.collectionAction },
    ],
    listens: [
      { id: "reload", channel: "reload", action: "activate", valueType: "none" },
      // Laid over `source.params` and handed to the Provider, as the Table takes them.
      { id: "bindingParamsChange", channel: "bindingParams", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableBindingParams },
    ],
  },
  fields: [
    { key: "source", type: "data-provider", providerKind: "collection", label: "Collection Provider" },
    {
      key: "itemRendererKey",
      type: "choice",
      label: "Item Renderer",
      presentation: "select",
      optionsProvider: {
        providerKey: PHI_AUTHORING_OPTION_PROVIDER_KEYS.collectionItemRenderers,
        loadMode: "client",
        // The list is a function of the binding, so changing the binding has to re-ask; `required` is
        // what keeps it empty, rather than wrong, until there is one.
        dependencies: [{ param: "source", source: "config", valuePath: "source", required: true }],
      },
      emptyOption: { value: "", label: "Provider default" },
      emptyValue: null,
      placeholder: "Bind a Collection Provider first",
    },
    { key: "presentation.title", type: "string", label: "Title" },
    { key: "presentation.description", type: "string", label: "Description" },
    {
      key: "presentation.mode",
      type: "choice",
      label: "Mode",
      options: [
        { value: "grid", label: "Grid" },
        { value: "masonry", label: "Masonry" },
        { value: "stack", label: "Stack" },
      ],
    },
    { key: "presentation.gap", type: "length", label: "Gap", min: 0 },
    { key: "presentation.minColumnWidth", type: "length", label: "Min Column Width", min: 0 },
    { key: "presentation.emptyDescription", type: "string", label: "Empty Description" },
    {
      key: "presentation.controlSize",
      type: "choice",
      label: "Control Size",
      options: [
        { value: "small", label: "Small" },
        { value: "medium", label: "Medium" },
        { value: "large", label: "Large" },
      ],
    },
    {
      key: "features.tools.mode",
      type: "choice",
      label: "Tools",
      options: [
        { value: "self-contained", label: "Self-contained" },
        { value: "external", label: "External" },
      ],
    },
    { key: "features.tools.reset", type: "boolean", label: "Reset Tool" },
    { key: "features.tools.reload", type: "boolean", label: "Reload Tool" },
    { key: "features.search.enabled", type: "boolean", label: "Search" },
    { key: "features.search.placeholder", type: "string", label: "Search Placeholder" },
    { key: "features.search.minWidth", type: "length", label: "Search Minimum Width", min: 0 },
    {
      key: "features.filters",
      type: "collection",
      presentation: "overlay",
      label: "Filters",
      itemKeyField: "key",
      itemLabelField: "key",
      addLabel: "Add filter",
      emptyLabel: "No filters",
      defaultItem: { key: "filter", control: "select" },
      itemFields: [
        { key: "key", type: "string", label: "Provider Filter Key", required: true },
        {
          key: "control",
          type: "choice",
          label: "Control",
          options: [
            { value: "select", label: "Select" },
            { value: "multi-select", label: "Multi Select" },
            { value: "cascader", label: "Cascader" },
          ],
        },
        { key: "placeholder", type: "string", label: "Placeholder" },
        { key: "width", type: "length", label: "Width", min: 0 },
        { key: "minWidth", type: "length", label: "Minimum Width", min: 0 },
        {
          key: "actions",
          type: "collection",
          label: "Companion Actions",
          itemKeyField: "key",
          itemLabelField: "label",
          addLabel: "Add action",
          emptyLabel: "No actions",
          defaultItem: { key: "action", display: "icon", mode: "normal" },
          itemFields: [
            { key: "key", type: "string", label: "Provider Action Key", required: true },
            { key: "label", type: "string", label: "Label" },
            { key: "description", type: "string", label: "Description" },
            { key: "icon", type: "icon", label: "Icon" },
            {
              key: "display",
              type: "choice",
              label: "Display",
              options: [
                { value: "icon", label: "Icon" },
                { value: "label", label: "Label" },
                { value: "icon-label", label: "Icon and Label" },
              ],
            },
            {
              key: "mode",
              type: "choice",
              label: "Mode",
              options: [
                { value: "normal", label: "Normal" },
                { value: "primary", label: "Primary" },
                { value: "danger", label: "Danger" },
              ],
            },
          ],
        },
      ],
    },
    {
      key: "features.actions.toolbar",
      type: "collection",
      presentation: "overlay",
      label: "Toolbar Actions",
      itemKeyField: "key",
      itemLabelField: "label",
      addLabel: "Add action",
      emptyLabel: "No actions",
      defaultItem: { key: "action", display: "icon", mode: "normal" },
      itemFields: [
        { key: "key", type: "string", label: "Provider Action Key", required: true },
        { key: "label", type: "string", label: "Label" },
        { key: "description", type: "string", label: "Description" },
        { key: "icon", type: "icon", label: "Icon" },
        {
          key: "display",
          type: "choice",
          label: "Display",
          options: [
            { value: "icon", label: "Icon" },
            { value: "label", label: "Label" },
            { value: "icon-label", label: "Icon and Label" },
          ],
        },
        {
          key: "mode",
          type: "choice",
          label: "Mode",
          options: [
            { value: "normal", label: "Normal" },
            { value: "primary", label: "Primary" },
            { value: "danger", label: "Danger" },
          ],
        },
      ],
    },
    /*
     * Drag reordering through the bound Provider's action (`itemKeys`, every key in the new order); off
     * in masonry, while a search or a filter narrows the list, and while it spans more than one page.
     */
    { key: "features.reorder.enabled", type: "boolean", label: "Drag Reordering" },
    { key: "features.reorder.actionKey", type: "string", label: "Reorder Action Key", placeholder: "reorder" },
    /*
     * The Media renderer's: where its upload goes and its picker opens (placeholders from the binding
     * params), the kind both offer, and whether only public Assets may be added. Other renderers ignore them.
     */
    { key: "features.media.folderPath", type: "string", label: "Media Folder Path", placeholder: "Shop Images / {category}" },
    {
      key: "features.media.mediaType",
      type: "choice",
      label: "Media Kind",
      presentation: "select",
      options: MEDIA_KINDS.map((kind) => ({ value: kind, label: kind })),
      emptyOption: { value: "", label: "Every kind" },
      emptyValue: null,
    },
    { key: "features.pagination.enabled", type: "boolean", label: "Pagination" },
    { key: "features.pagination.pageSize", type: "number", label: "Page Size", min: 1, precision: 0 },
    { key: "features.pagination.compact", type: "boolean", label: "Compact Pagination" },
    { key: "features.pagination.pageSizes", type: "number-list", label: "Page Sizes", min: 1 },
  ],
  defaultConfig: {
    presentation: { mode: "grid", controlSize: "small" },
    features: { tools: { mode: "self-contained", reload: false, reset: false } },
    source: null,
    signalRoutes: null,
  },
  parseConfig: parsePhiCmsCollectionViewWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiCmsCollectionViewWidgetConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "requiredRuntimeControllers"
  | "title"
  | "description"
  | "category"
  | "iconFamily"
  | "slotSizePolicy"
  | "runtimeSignals"
  | "fields"
  | "defaultConfig"
  | "parseConfig"
>;

export const PHI_COLLECTION_VIEW_WIDGET_PLUGIN_TYPE = PhiCmsWidgetType.CollectionView;
