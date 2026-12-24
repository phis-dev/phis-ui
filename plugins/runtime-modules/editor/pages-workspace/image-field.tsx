"use client";

import { PhiFlexControl } from "../../../../components/controls/phi-flex-control";
import { PhiTypographyControl } from "../../../../components/controls/phi-typography-control";
import { usePhiAuthoringAssetDetails } from "../../../../components/media/use-authoring-asset-details";
import { PhiInternalAssetReferencePickerButton } from "../../../../components/widgets/client/shared/phi-widget-image-tool-button";
import type { PhiEditorPagesLabels } from "../trees/editor-pages-label-set";
import { readPhiEditorBoundPatch, type PhiEditorPageText, type PhiEditorPageTextValue } from "./model";

/** The picture the Widget shows, and another chosen from the Media library. */
export function PhiEditorImageField({
  text,
  labels,
  disabled,
  onChange,
}: {
  text: PhiEditorPageText;
  labels: PhiEditorPagesLabels;
  disabled: boolean;
  onChange: (value: PhiEditorPageTextValue) => void;
}) {
  const assetId = typeof text.value === "number" ? text.value : null;
  const asset = usePhiAuthoringAssetDetails(assetId);
  const src = asset ? asset.previewUrl ?? asset.thumbnailUrl ?? asset.deliveryUrl : null;
  return (
    <PhiFlexControl orientation="vertical" gap={4}>
      {/* Above the picture: the library opens below it, where it has the most room. */}
      {disabled ? null : (
        <PhiInternalAssetReferencePickerButton
          ariaLabel={labels.selectImage}
          value={assetId}
          onClear={() => onChange(null)}
          onSelect={(picked) => {
            const value = readPhiEditorBoundPatch(
              { sourceKind: "asset", [text.sourceField]: picked.id },
              text.sourceField,
            );
            if (value !== undefined) onChange(value);
          }}
        />
      )}
      {src ? (
        // The library's own preview address; the Widget's framing is the structure's.
        <img src={src} alt={asset?.altText ?? asset?.title ?? ""} style={{ maxWidth: "100%", maxHeight: 240, objectFit: "contain", alignSelf: "flex-start" }} />
      ) : (
        <PhiTypographyControl type="secondary">{assetId == null ? labels.noImage : `#${assetId}`}</PhiTypographyControl>
      )}
    </PhiFlexControl>
  );
}
