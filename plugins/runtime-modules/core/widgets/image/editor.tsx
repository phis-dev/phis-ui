"use client";

import { useEffect, useRef } from "react";

import {
  normalizePhiImageAssetVariantKey,
  resolvePhiImageAssetVariantSpec,
} from "../../../../../constants/media";
import type { PhiMediaAsset } from "../../../../../types/media";
import type { PhiCmsImageWidgetConfig } from "./config";
import { PHI_IMAGE_WIDGET_DEFAULT_LABELS } from "../../../../../components/widgets/label-types/image";
import { PhiMaskPickerButton } from "../../../../../components/widgets/client/shared/phi-mask-picker";
import { PhiWidgetImageToolButton } from "../../../../../components/widgets/client/shared/phi-widget-image-tool-button";
import { PhiImageWidget } from "./client";
import { usePhiAuthoringAssetDetails } from "../../../../../components/media/use-authoring-asset-details";
import { PhiTypographyControl } from "../../../../../components/controls/phi-typography-control";

export type PhiImageWidgetEditorProps = {
  config?: PhiCmsImageWidgetConfig | null;
  onChange?: (patch: Partial<PhiCmsImageWidgetConfig>) => void;
};

function formatImageEditorOverlaySize(
  config: PhiCmsImageWidgetConfig | null | undefined,
  asset: PhiMediaAsset | null,
  width: number | string | null | undefined,
  height: number | string | null | undefined,
) {
  const variantKey = normalizePhiImageAssetVariantKey(config?.variantKey);
  const variantSpec = config?.sourceKind === "asset"
    ? resolvePhiImageAssetVariantSpec(variantKey)
    : null;
  const resolvedWidth = config?.imageSize != null
    ? width
    : variantSpec?.width ?? asset?.width ?? width;
  const resolvedHeight = config?.imageSize != null
    ? height
    : variantSpec?.height ?? asset?.height ?? height;

  if (resolvedWidth == null || resolvedHeight == null) {
    return null;
  }

  return `${resolvedWidth}x${resolvedHeight}`;
}

export function PhiImageWidgetEditor({ config, onChange }: PhiImageWidgetEditorProps) {
  const assetId = config?.sourceKind === "asset" ? config.assetId : null;
  const variantKey = normalizePhiImageAssetVariantKey(config?.variantKey);
  const previousVariantKeyRef = useRef<PhiCmsImageWidgetConfig["variantKey"] | null>(null);
  const resolvedAssetDetails = usePhiAuthoringAssetDetails(assetId);

  useEffect(() => {
    if (assetId == null || !resolvedAssetDetails) {
      previousVariantKeyRef.current = variantKey;
      return;
    }

    const previousVariantKey = previousVariantKeyRef.current;
    previousVariantKeyRef.current = variantKey;
    /*
     * The version of the renditions travels with the node, so a new rendition of the same picture is
     * noticed; it is refreshed whenever a variant is chosen and when the choice goes back to the original.
     * The blur is not copied: the page takes it from the Asset it resolves.
     */
    const choseVariantOrOriginal = variantKey != null || previousVariantKey != null;
    const variantVersion = resolvedAssetDetails.variantVersion ?? null;
    if (!choseVariantOrOriginal || (config?.variantVersion ?? null) === variantVersion) {
      return;
    }
    onChange?.({ variantVersion });
  }, [
    assetId,
    config?.variantVersion,
    resolvedAssetDetails,
    variantKey,
    onChange,
  ]);

  const overlaySize = formatImageEditorOverlaySize(
    config,
    resolvedAssetDetails,
    config?.imageSize?.width ?? resolvedAssetDetails?.width,
    config?.imageSize?.height ?? resolvedAssetDetails?.height,
  );

  return (
    // The canvas holds this in a flex row, where `minWidth: 0` lets a picture wider than its slot come down to it.
    <div style={{ position: "relative", display: "inline-block", minWidth: 0, maxWidth: "100%" }}>
      <PhiImageWidget
        labels={PHI_IMAGE_WIDGET_DEFAULT_LABELS}
        config={config ?? undefined}
        resolvedAsset={resolvedAssetDetails}
        focalRect={resolvedAssetDetails?.focalRect ?? null}
        authoringCanvas
      />
      {assetId != null ? (
        <PhiTypographyControl
          style={{
            position: "absolute",
            top: "0.375rem",
            right: "0.375rem",
            color: "#fff",
            fontSize: 14,
            lineHeight: 1,
            textShadow: "0 1px 2px rgba(0, 0, 0, 0.95), 0 0 4px rgba(0, 0, 0, 0.85)",
            pointerEvents: "none",
          }}
        >
          #{assetId}
        </PhiTypographyControl>
      ) : null}
      {overlaySize ? (
        <PhiTypographyControl
          style={{
            position: "absolute",
            left: "0.375rem",
            bottom: "0.375rem",
            color: "#fff",
            fontSize: 14,
            lineHeight: 1,
            textShadow: "0 1px 2px rgba(0, 0, 0, 0.95), 0 0 4px rgba(0, 0, 0, 0.85)",
            pointerEvents: "none",
          }}
        >
          {overlaySize}
        </PhiTypographyControl>
      ) : null}
    </div>
  );
}

export function PhiImageWidgetEditorTools({
  config,
  onChange,
}: PhiImageWidgetEditorProps) {
  return (
    <span
      style={{ display: "inline-flex" }}
    >
      <PhiWidgetImageToolButton
        value={config?.sourceKind === "asset" ? config.assetId ?? null : null}
        // `assetId: null` is what removing the picture writes; the parsed config reads it as absent.
        onChange={(patch) => onChange?.(patch as Partial<PhiCmsImageWidgetConfig>)}
      />
      {/*
        * Above the image rather than below its tools: the tools sit on the image's top edge, and a picker
        * hanging down from them covered exactly the picture the mask is being set on.
        */}
      <PhiMaskPickerButton
        placement="topRight"
        value={config?.mask}
        onChange={(mask) => {
          onChange?.({ mask });
        }}
      />
    </span>
  );
}
