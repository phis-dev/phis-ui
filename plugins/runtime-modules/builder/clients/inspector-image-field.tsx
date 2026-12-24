"use client";

import { PhiFlexControl } from "../../../../components/controls/phi-flex-control";
import { PhiSelectControl } from "../../../../components/controls/phi-select-control";
import { PhiTextControl } from "../../../../components/controls/phi-text-control";
import { PhiMediaPickerBinding } from "../../../../components/media/phi-media-picker-binding";
import { usePhiMediaPickerLabels } from "../../../../components/media/phi-media-picker-labels";
import type { PhiInspectorWidgetLabels } from "../../../../components/widgets/label-types/inspector";
import { PHI_SEARCH_WIDGET_DEFAULT_LABELS } from "../../../../components/widgets/label-types/search";
import { PHI_IMAGE_VARIANT_OPTIONS } from "../../../../components/widgets/config/image-variant-options";
import { PhiInspectorFieldRow } from "../../../../components/widgets/inspector-field-row";
import { usePhiAuthoringAssetDetails } from "../../../../components/media/use-authoring-asset-details";
import { PhiImageAssetVariantKey, PhiMediaKind } from "../../../../constants/media";

const PHI_IMAGE_FIELD_ORIGINAL_VARIANT = "__original__";

/**
 * A Widget's picture, chosen and described in one place: which picture, in which rendition, and what it
 * says to a reader who cannot see it. The picture is chosen with the house's media picker, the one the
 * Background control uses; this adds only what a picture placed on its own also needs.
 *
 * It writes the keys every image source is read from (`readPhiMediaImageSourceConfig`) -- `sourceKind`,
 * `assetId`, `variantKey`, `sourceUrl` -- and `alt`. No `variantVersion`: the Card draws the resolved
 * Asset's own, so a stored one only went stale; choosing a picture clears one an older field wrote. An Asset is picked from the media
 * library; without one, an address stands for a picture from elsewhere. Removing the picture clears both,
 * so nothing of the old one is left to come back; the Asset is cleared as `null`, which a content save writes.
 */
export function PhiInspectorImageFieldControl({
  config,
  labels,
  disabled,
  onChange,
}: {
  config: Record<string, unknown>;
  labels: Pick<PhiInspectorWidgetLabels["fields"], "originalVariant" | "imageVariant" | "imageUrl" | "imageAltText">;
  disabled?: boolean;
  onChange?: (patch: Record<string, unknown>) => void;
}) {
  const mediaPickerLabels = usePhiMediaPickerLabels();
  const assetId = config.sourceKind === "asset" && typeof config.assetId === "number" ? config.assetId : null;
  const asset = usePhiAuthoringAssetDetails(assetId);
  const sourceUrl = typeof config.sourceUrl === "string" ? config.sourceUrl : "";
  const variantKey: number | string = typeof config.variantKey === "number" ? config.variantKey : PHI_IMAGE_FIELD_ORIGINAL_VARIANT;
  const editable = !disabled && onChange != null;

  return (
    <PhiFlexControl vertical gap={8} style={{ width: "100%", minWidth: 0 }}>
      <PhiMediaPickerBinding
        config={{
          mediaType: PhiMediaKind.Image,
          pageSize: 12,
          showPagination: true,
          showGroupFilter: true,
          showSearchBar: true,
        }}
        labels={mediaPickerLabels}
        searchLabels={PHI_SEARCH_WIDGET_DEFAULT_LABELS}
        // The Inspector stands at the window's right: the library opens over the canvas.
        placement="left"
        value={assetId}
        onAssetSelect={editable
          ? (picked) => onChange?.({
              sourceKind: "asset",
              assetId: picked.id,
              variantKey: PhiImageAssetVariantKey.Card,
              variantVersion: undefined,
              sourceUrl: undefined,
            })
          : undefined}
        onAssetClear={editable
          ? () => onChange?.({
              sourceKind: "url",
              // Said, not left out: where the picture is bound content, leaving it out would keep it.
              assetId: null,
              variantKey: undefined,
              variantVersion: undefined,
              sourceUrl: undefined,
            })
          : undefined}
      />
      {assetId != null ? (
        <PhiInspectorFieldRow label={labels.imageVariant}>
          <PhiSelectControl<number | string>
            value={variantKey}
            options={[{ value: PHI_IMAGE_FIELD_ORIGINAL_VARIANT, label: labels.originalVariant, separator: "after" }, ...PHI_IMAGE_VARIANT_OPTIONS]}
            disabled={!editable}
            style={{ width: "100%" }}
            onChange={(next) => onChange?.({
              variantKey: next === PHI_IMAGE_FIELD_ORIGINAL_VARIANT ? null : next,
            })}
          />
        </PhiInspectorFieldRow>
      ) : (
        <PhiInspectorFieldRow label={labels.imageUrl}>
          <PhiTextControl
            value={sourceUrl}
            inputType="url"
            placeholder="https://"
            disabled={!editable}
            style={{ width: "100%" }}
            onChange={(next) => onChange?.({ sourceKind: "url", sourceUrl: next?.trim() || undefined })}
          />
        </PhiInspectorFieldRow>
      )}
      <PhiInspectorFieldRow label={labels.imageAltText}>
        <PhiTextControl
          value={typeof config.alt === "string" ? config.alt : ""}
          /* An Asset brings its own; this replaces it for this placement only. */
          placeholder={asset?.altText ?? undefined}
          disabled={!editable}
          style={{ width: "100%" }}
          onChange={(next) => onChange?.({ alt: next || undefined })}
        />
      </PhiInspectorFieldRow>
    </PhiFlexControl>
  );
}
