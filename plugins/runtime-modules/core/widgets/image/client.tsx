"use client";

import type { PhiClientBlockBaseProps } from "../../../../../types";
import type { PhiCmsImageWidgetConfig } from "./config";
import { isPhiMediaAssetOriginalOptimizable, isPhiMediaAssetPublic } from "../../../../../constants/media";
import type { PhiMediaAsset } from "../../../../../types/media";
import { resolvePhiImagePresentation } from "../../../../../components/media/image-presentation";
import type { PhiImageWidgetLabels } from "../../../../../components/widgets/label-types/image";
import { usePhiConfig } from "../../../../../components/root/phi-config-provider";
import { resolvePhiMaskStyle } from "../../../../../components/widgets/config/mask";
import { PhiEmptyControl } from "../../../../../components/controls/phi-empty-control";
import { PhiImageControl } from "../../../../../components/controls/phi-image-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";
import { PhiIcon } from "../../../../../components/shell/phi-icon";
import { resolvePhiPictureSurface } from "../../../../../components/media/picture-surface";

function formatImageSize(value: number | string | null | undefined) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return `${value}px`;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }

  return undefined;
}

export type PhiImageWidgetProps = PhiClientBlockBaseProps<
  PhiImageWidgetLabels,
  PhiCmsImageWidgetConfig
> & {
  resolvedAsset?: PhiMediaAsset | null;
  focalRect?: unknown;
  authoringAssetVariantPreview?: boolean;
  /** True on the Editor canvas (the Image's editor passes it); a live page never sets it. */
  authoringCanvas?: boolean;
};

function resolveImageDimension(
  overrideSize: boolean,
  overrideValue: number | string | null | undefined,
  presentedValue: number | null,
) {
  if (overrideSize) {
    return overrideValue ?? presentedValue ?? null;
  }

  return presentedValue ?? null;
}

export function PhiImageWidget({
  labels,
  config,
  resolvedAsset,
  focalRect,
  authoringAssetVariantPreview = false,
  authoringCanvas = false,
}: PhiImageWidgetProps) {
  const { token } = usePhiConfig();
  const sourceKind = config?.sourceKind ?? "url";
  const configAssetId = config?.sourceKind === "asset" ? config.assetId : undefined;
  const configVariantKey = config?.sourceKind === "asset" ? config.variantKey : undefined;
  const configVariantVersion = config?.sourceKind === "asset" ? config.variantVersion : undefined;
  const configSourceUrl = config?.sourceKind !== "asset" && typeof config?.sourceUrl === "string"
    ? config.sourceUrl
    : undefined;
  const presentation = resolvePhiImagePresentation({
    sourceKind,
    assetId: resolvedAsset?.id ?? configAssetId,
    variantKey: configVariantKey,
    variantVersion: resolvedAsset?.variantVersion ?? configVariantVersion,
    deliveryRevision: resolvedAsset?.deliveryRevision,
    originalUrl: resolvedAsset?.deliveryUrl,
    sourceUrl: configSourceUrl,
    focalRect: focalRect ?? resolvedAsset?.focalRect,
    fit: config?.fit,
    objectPosition: config?.objectPosition,
    sourceWidth: resolvedAsset?.width,
    sourceHeight: resolvedAsset?.height,
    simulateVariantCrop: authoringAssetVariantPreview,
  });
  const renderUrl = presentation.url;
  const overrideSize = config?.imageSize != null;
  const width = resolveImageDimension(overrideSize, config?.imageSize?.width, presentation.width);
  const height = resolveImageDimension(overrideSize, config?.imageSize?.height, presentation.height);
  const alt = (sourceKind === "asset"
    ? (resolvedAsset?.altText ?? "")
    : (config?.alt ?? resolvedAsset?.altText ?? "")).trim();
  const title = (sourceKind === "asset"
    ? (resolvedAsset?.title ?? "")
    : (config?.title ?? resolvedAsset?.title ?? "")).trim();
  const isPublicAsset = isPhiMediaAssetPublic(
    resolvedAsset?.deliveryPolicy,
    resolvedAsset?.lifecycleStatus,
  );
  /*
   * A generated variant is raster and optimisable whenever the Asset is public; the original is the
   * Asset's own bytes, which the optimiser refuses for an SVG.
   */
  const optimizable = presentation.kind === "generated-variant"
    ? isPublicAsset
    : resolvedAsset != null && isPhiMediaAssetOriginalOptimizable(resolvedAsset);
  const renderedWidth = formatImageSize(width);
  const renderedHeight = formatImageSize(height);
  const maskStyle = resolvePhiMaskStyle(config?.mask);
  /*
   * The picture's own Surface (`components/media/picture-surface.ts`): its corners, the Theme's surface
   * step where it states none, and its edge, depth and ground on the picture's box.
   */
  const pictureSurface = resolvePhiPictureSurface(config?.surface);
  const radiusStyle = pictureSurface.corners;

  /* A stated size is the box's size exactly: no text, no minimum height, nothing that spills out of it. */
  const sizedBox = overrideSize && renderedWidth != null && renderedHeight != null;
  const sizedPlaceholderStyle = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    boxSizing: "border-box" as const,
    width: renderedWidth,
    height: renderedHeight,
    overflow: "hidden",
    ...radiusStyle,
    border: `1px dashed ${token.colorBorderSecondary}`,
    background: token.colorBgContainer,
    color: token.colorTextTertiary,
  };

  if (!renderUrl && config?.recordField) {
    /*
     * A picture bound to a field of the page record, with none to show: a live page draws nothing, as
     * every Widget bound to a field the record lacks (MODULES.md); the canvas only says where the
     * picture comes from, never that no source is configured.
     */
    if (!authoringCanvas) {
      return null;
    }
    const recordText = `${labels.recordSource} ${config.recordField}`;
    if (sizedBox) {
      return (
        <div title={recordText} aria-label={recordText} role="img" style={sizedPlaceholderStyle}>
          <PhiIcon name="picture" size="inherit" />
        </div>
      );
    }
    return (
      <PhiFlexControl
        align="center"
        justify="center"
        style={{
          minHeight: 160,
          width: renderedWidth ?? "100%",
          height: renderedHeight,
          ...radiusStyle,
          border: `1px dashed ${token.colorBorderSecondary}`,
          background: token.colorBgContainer,
          color: token.colorTextSecondary,
          padding: token.paddingLG,
          textAlign: "center",
        }}
      >
        <PhiTypographyControl type="secondary">{recordText}</PhiTypographyControl>
      </PhiFlexControl>
    );
  }

  if (!renderUrl && sizedBox) {
    const emptyText = `${labels.emptyTitle}: ${labels.emptyDescription}`;
    return (
      <div title={emptyText} aria-label={emptyText} role="img" style={sizedPlaceholderStyle}>
        <PhiIcon name="picture" size="inherit" />
      </div>
    );
  }

  if (!renderUrl) {
    return (
      <PhiFlexControl
        align="center"
        justify="center"
        vertical
        gap={6}
        style={{
          minHeight: 160,
          width: renderedWidth ?? "100%",
          height: renderedHeight,
          ...radiusStyle,
          border: `1px dashed ${token.colorBorderSecondary}`,
          background: token.colorBgContainer,
          color: token.colorTextSecondary,
          padding: token.paddingLG,
          textAlign: "center",
        }}
      >
        {/* The picture alone: the two lines below are this Widget's own wording, not an empty state's. */}
        <PhiEmptyControl />
        <PhiTypographyControl type="secondary" strong={false}>
          {labels.emptyTitle}
        </PhiTypographyControl>
        <PhiTypographyControl type="secondary">{labels.emptyDescription}</PhiTypographyControl>
      </PhiFlexControl>
    );
  }

  return (
    <PhiImageControl
      presentation={presentation}
      source={sourceKind === "asset" ? "asset" : config?.trusted === true ? "trusted-url" : "url"}
      alt={alt}
      title={title || undefined}
      width={width}
      height={height}
      blurDataUrl={resolvedAsset?.blurDataUrl}
      optimizable={optimizable}
      sizes={config?.sizes}
      preload={config?.preload === true && isPublicAsset}
      preview={(config?.previewMode ?? "none") === "lightbox"}
      zoom={config?.previewMode === "native"}
      style={{
        ...pictureSurface.style,
        ...maskStyle,
        // Every corner has a radius now, the Theme's at least, so the box always clips its picture.
        overflow: "hidden",
      }}
      imageStyle={radiusStyle}
    />
  );
}
