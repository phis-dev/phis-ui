import { isPhiRecord } from "../../../../../helpers/is-record";
import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsMediaPickerWidgetConfig } from "../../../../../types/media";
import { normalizePhiMediaKind, PhiMediaKind } from "../../../../../constants/media";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import {
  PHI_SIGNAL_VALUE_SCHEMAS,
} from "../../../../../types/signals";
import { PHI_ASSET_RUNTIME_DATA_PROVIDER_KEYS } from "../../ids";
import { resolvePhiAssetControllerRouteRequirements } from "../../../../../components/media/asset-controller-requirement";
import type { PhiProviderResourceSource } from "../../../../../types/runtime-data-provider";
import { readBoolean, readNumber, readString } from "../../../../../components/widgets/config/parser-primitives";
import {
  PHI_MEDIA_PICKER_DEFAULT_COLUMN_WIDTH,
  PHI_MEDIA_PICKER_MAX_COLUMN_WIDTH,
  PHI_MEDIA_PICKER_MIN_COLUMN_WIDTH,
  normalizePhiMediaPickerMinColumnWidth,
} from "../../../../../components/controls/phi-media-picker-control-contract";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

const PHI_MEDIA_PICKER_DATA_SOURCE = {
  providerKey: PHI_ASSET_RUNTIME_DATA_PROVIDER_KEYS.mediaCollection,
  resourceKey: "assets",
} as const satisfies PhiProviderResourceSource;

function normalizePhiCmsMediaPickerWidgetConfig(config: unknown): PhiCmsMediaPickerWidgetConfig {
  if (!isPhiRecord(config)) {
    return {
      mediaType: PhiMediaKind.Image,
      presentationFlags: null,
      pageSize: 20,
      minColumnWidth: PHI_MEDIA_PICKER_DEFAULT_COLUMN_WIDTH,
      showSearchBar: true,
      showFolderFilter: true,
      showPagination: true,
      signalRoutes: null,
      dataSource: PHI_MEDIA_PICKER_DATA_SOURCE,
    };
  }

  const raw = config as Record<string, unknown>;
  const rawMediaType = readString(raw.mediaType);
  return {
    mediaType: rawMediaType ? normalizePhiMediaKind(rawMediaType) : PhiMediaKind.Image,
    presentationFlags: readNumber(raw.presentationFlags) ?? null,
    pageSize: readNumber(raw.pageSize) ?? 20,
    minColumnWidth: normalizePhiMediaPickerMinColumnWidth(raw.minColumnWidth),
    showSearchBar: readBoolean(raw.showSearchBar) ?? true,
    showFolderFilter: readBoolean(raw.showFolderFilter) ?? true,
    showPagination: readBoolean(raw.showPagination) ?? true,
    signalRoutes: readPhiConfigSignalRoutes(raw),
    dataSource: PHI_MEDIA_PICKER_DATA_SOURCE,
  };
}

function parsePhiCmsMediaPickerWidgetConfig(
  config: Record<string, unknown>,
): PhiCmsMediaPickerWidgetConfig {
  return normalizePhiCmsMediaPickerWidgetConfig(config);
}

export const PHI_MEDIA_PICKER_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("media-picker"),
  typeKey: "media-picker",
  slotSizePolicy: "intrinsic",
  // The Controller this picker's routes tell what is searched and chosen, where the placement wires any.
  requiredRuntimeControllers: ({ config }) => resolvePhiAssetControllerRouteRequirements(config.signalRoutes),
  title: "Media library",
  description: "Button-based media picker with search, read-only folder context, thumbnails, and pagination.",
  category: "media",
  iconFamily: "content",
  runtimeSignals: {
    emits: [
      { id: "kind", action: "change", valueType: "string" },
      { id: "presentationFlags", action: "change", valueType: "number[]" },
      { id: "query", action: "change", valueType: "string" },
      { id: "path", action: "change", valueType: "path" },
      { id: "reload", action: "activate", valueType: "none" },
      { id: "pagination", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.pagination },
      { id: "selection", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.mediaAssetSelection },
    ],
  },
  fields: [
    { key: "mediaType", type: "string", label: "Media Type" },
    { key: "presentationFlags", type: "number", label: "PresentationFlags", min: 0, precision: 0 },
    { key: "pageSize", type: "number", label: "Page Size", min: 1, precision: 0 },
    {
      key: "minColumnWidth",
      type: "number",
      label: "Tile Size",
      min: PHI_MEDIA_PICKER_MIN_COLUMN_WIDTH,
      max: PHI_MEDIA_PICKER_MAX_COLUMN_WIDTH,
      precision: 0,
    },
    { key: "showSearchBar", type: "boolean", label: "Show Search Bar" },
    { key: "showFolderFilter", type: "boolean", label: "Show Folder Filter" },
    { key: "showPagination", type: "boolean", label: "Show Pagination" },
  ],
  defaultConfig: {
    mediaType: "image",
    presentationFlags: null,
    pageSize: 20,
    minColumnWidth: PHI_MEDIA_PICKER_DEFAULT_COLUMN_WIDTH,
    showSearchBar: true,
    showFolderFilter: true,
    showPagination: true,
    dataSource: PHI_MEDIA_PICKER_DATA_SOURCE,
  },
  parseConfig: parsePhiCmsMediaPickerWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiCmsMediaPickerWidgetConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "requiredRuntimeControllers"
  | "slotSizePolicy"
  | "title"
  | "description"
  | "category"
  | "iconFamily"
  | "runtimeSignals"

  | "fields"
  | "defaultConfig"
  | "parseConfig"
>;
