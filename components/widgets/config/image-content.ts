import { PhiImageAssetVariantKey } from "../../../constants/media";

/*
 * The Image's bound content, shared by the Image itself and by the Builder, which edits its config
 * against that content.
 */

export const PHI_IMAGE_CONTENT_BINDING = {
  storage: "asset",
  sourceField: "assetId",
  translatable: true,
  skipWhenConfigFieldValue: { field: "sourceKind", value: "url", andConfigField: "sourceUrl" },
  recordField: "recordField",
} as const;

/**
 * The config as the bound content has it. Content, where there is any, decides the picture -- "no image"
 * included, so neither a cleared Image nor a preset's shipped picture comes back. An Author puts a picture
 * in without touching `sourceKind`, so content with an Asset also says it is one. Without content the
 * config decides alone: an `assetId` left behind in URL mode is no picture. An Image with an address of
 * its own keeps no content and shows the address.
 */
export function applyPhiImageWidgetContent<TConfig extends object>(
  config: TConfig,
  content: { assetId?: number | null } | null | undefined,
): TConfig {
  const own = config as { sourceKind?: unknown; sourceUrl?: unknown; assetId?: unknown };
  if (!content || (own.sourceKind !== "asset" && typeof own.sourceUrl === "string" && own.sourceUrl.trim())) {
    return config;
  }
  const assetId = content.assetId ?? undefined;
  if (own.sourceKind === "asset") {
    // The stored version of the renditions belongs to the config's own picture.
    return own.assetId === assetId ? config : { ...config, assetId, variantVersion: undefined };
  }
  return assetId === undefined
    ? { ...config, assetId }
    : { ...config, sourceKind: "asset", assetId, variantKey: PhiImageAssetVariantKey.Card, variantVersion: undefined };
}
