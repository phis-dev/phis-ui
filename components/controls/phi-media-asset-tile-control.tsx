"use client";

import { resolvePhiMediaAssetTypeLabel } from "../media/asset-type-label";
import { Flex, Typography } from "antd";
import NextImage from "next/image";
import type { CSSProperties } from "react";

import { PhiMediaKind, isPhiMediaAssetOriginalOptimizable, isPhiMediaAssetPublic } from "../../constants/media";
import { resolvePhiThemeBorderLine } from "../../helpers/border-widget-style";
import type { PhiControlSize } from "../../types/control";
import type { PhiMediaCollectionItem } from "../../types/media";
import { resolvePhiMediaAssetDisplayDimensions } from "../media/phi-image-preview-data";
import { PhiMediaKindIcon } from "../media/phi-media-kind-icon";
import { PhiMediaRestrictedIcon } from "../media/phi-media-restricted-icon";
import { usePhiConfig } from "../root/phi-config-provider";
import { PhiButtonControl } from "./phi-button-control";
import { PhiConfirmControl } from "./phi-confirm-control";
import {
  PhiCollectionLayoutControl,
  type PhiCollectionLayoutControlProps,
} from "./phi-collection-layout-control";
import { PhiSkeletonControl } from "./phi-skeleton-control";
import { PhiIcon } from "../shell/phi-icon";

/**
 * What a tile reads of an Asset, and nothing more: a whole `PhiMediaAssetTile` fits, and so does an
 * Asset a Module holds in a shape of its own with these fields (`width`/`height` for the dimensions
 * label, `deliveryPolicy`/`lifecycleStatus` for whether the picture is public and may be optimised). The
 * item a Collection hands the Media renderer is this and its Folder (`PhiMediaCollectionItem`).
 */
export type PhiMediaAssetTileControlAsset = Omit<PhiMediaCollectionItem, "folderId">;

/** `onSelect` and `onDelete` hand back the Asset as it was passed in, in its own type. */
export type PhiMediaAssetTileControlProps<TAsset extends PhiMediaAssetTileControlAsset = PhiMediaAssetTileControlAsset> = {
  asset: TAsset;
  minColumnWidth: string | number;
  selected?: boolean;
  mode?: "grid" | "masonry" | "stack";
  size?: PhiControlSize;
  disabled?: boolean;
  /**
   * Whether this tile's own delete is in flight.
   *
   * Per tile rather than per grid: a listing may have two deletions running, and each one is answered
   * where it was started. The button reports it and refuses a second press while it stands.
   */
  deleting?: boolean;
  onSelect?: (asset: TAsset) => void;
  onDelete?: (asset: TAsset) => void;
  deleteLabel?: string;
  /** Asked before `onDelete` runs, where the delete destroys something; without it the button deletes at once. */
  deleteConfirm?: { title: string; confirmLabel: string; cancelLabel: string };
  showTypeLabel?: boolean;
  showDeleteAction?: boolean;
  showDimensions?: boolean;
  showIdLabel?: boolean;
};

export function PhiMediaAssetTileControl<TAsset extends PhiMediaAssetTileControlAsset = PhiMediaAssetTileControlAsset>({
  asset,
  minColumnWidth,
  selected = false,
  mode = "grid",
  size = "medium",
  disabled = false,
  deleting = false,
  onSelect,
  onDelete,
  deleteLabel,
  deleteConfirm,
  showTypeLabel = true,
  showDeleteAction = false,
  showDimensions = true,
  showIdLabel = false,
}: PhiMediaAssetTileControlProps<TAsset>) {
  const { token } = usePhiConfig();
  const compact = size === "small";
  const assetTileIconSize = compact ? 20 : 24;
  // A tile's captions are labels, not body text: the small step of the scale at either tile size.
  const assetTileLabelFontSize = token.fontSizeSM;
  const isSelectable = Boolean(onSelect) && !disabled;
  const isPublic = isPhiMediaAssetPublic(asset.deliveryPolicy, asset.lifecycleStatus);
  const isRestricted = !isPublic;
  const displayDimensions = resolvePhiMediaAssetDisplayDimensions(asset);
  const imageUrl = asset.thumbnailUrl ?? asset.previewUrl ?? asset.deliveryUrl;
  // The thumbnail and the preview are raster variants; only the original can be an SVG the optimiser refuses.
  const optimizable = imageUrl === asset.deliveryUrl ? isPhiMediaAssetOriginalOptimizable(asset) : isPublic;
  const cardStyle: CSSProperties = {
    border: resolvePhiThemeBorderLine(selected ? token.colorPrimary : token.colorBorderSecondary),
    // A tile is a surface, so its corner is the Site's step rather than the widest one the scale has
    // (THEME.md, "Control shape"). No antd fallback beside it: `usePhiConfig` above throws without the
    // Provider, and the Provider is what writes this property, so there is no render that could need one.
    borderRadius: "var(--phi-surface-radius)",
    overflow: "hidden",
    padding: 0,
    cursor: isSelectable ? "pointer" : "default",
    background: selected ? token.colorFillQuaternary : token.colorBgContainer,
    boxShadow: selected ? token.boxShadowTertiary : "none",
    opacity: disabled ? 0.65 : undefined,
    textAlign: "left",
    width: "100%",
    height: mode === "stack" ? "100%" : undefined,
    position: "relative",
    isolation: "isolate",
  };

  return (
    <div
      role={isSelectable ? "button" : undefined}
      aria-pressed={isSelectable ? selected : undefined}
      aria-disabled={disabled || undefined}
      tabIndex={isSelectable ? 0 : undefined}
      style={cardStyle}
      onClick={isSelectable ? () => onSelect?.(asset) : undefined}
      onKeyDown={isSelectable
        ? (event) => {
            if (event.key !== "Enter" && event.key !== " ") {
              return;
            }

            event.preventDefault();
            onSelect?.(asset);
          }
        : undefined}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "1 / 1",
          background: token.colorFillTertiary,
          overflow: "hidden",
        }}
      >
        {asset.kind === PhiMediaKind.Image ? (
          <NextImage
            alt={asset.altText ?? asset.title ?? asset.originalName}
            src={imageUrl}
            fill
            unoptimized={!optimizable}
            sizes={typeof minColumnWidth === "number" ? `${minColumnWidth}px` : minColumnWidth}
            placeholder={asset.blurDataUrl ? "blur" : "empty"}
            blurDataURL={asset.blurDataUrl ?? undefined}
            style={{ objectFit: "cover" }}
          />
        ) : isRestricted ? (
          <Flex align="center" justify="center" style={{ width: "100%", height: "100%" }}>
            <PhiMediaRestrictedIcon size={assetTileIconSize} title="restricted" />
          </Flex>
        ) : (
          <Flex align="center" justify="center" style={{ width: "100%", height: "100%" }}>
            <PhiMediaKindIcon kind={asset.kind} size={assetTileIconSize} />
          </Flex>
        )}
        {showDimensions && asset.kind === PhiMediaKind.Image && displayDimensions ? (
          <Typography.Text
            style={{
              position: "absolute",
              left: "0.375rem",
              top: "0.375rem",
              color: token.colorTextLightSolid,
              fontSize: assetTileLabelFontSize,
              lineHeight: 1,
              textShadow: "0 1px 2px rgba(0, 0, 0, 0.95), 0 0 4px rgba(0, 0, 0, 0.85)",
              pointerEvents: "none",
            }}
          >
            {displayDimensions.width}x{displayDimensions.height}
          </Typography.Text>
        ) : null}
        {showIdLabel && asset.id != null ? (
          <Typography.Text
            style={{
              position: "absolute",
              top: "0.375rem",
              right: "0.375rem",
              color: token.colorTextLightSolid,
              fontSize: assetTileLabelFontSize,
              lineHeight: 1,
              textShadow: "0 1px 2px rgba(0, 0, 0, 0.95), 0 0 4px rgba(0, 0, 0, 0.85)",
              pointerEvents: "none",
            }}
          >
            #{asset.id}
          </Typography.Text>
        ) : null}
        <div
          style={{
            position: "absolute",
            zIndex: 1,
            right: 0,
            bottom: 0,
            left: 0,
            paddingBlock: token.paddingXXS,
            paddingInline: token.paddingXS,
            background: token.colorBgMask,
          }}
        >
          <Typography.Text
            strong
            ellipsis
            title={asset.title ?? asset.originalName}
            style={{
              display: "block",
              color: token.colorTextLightSolid,
              fontSize: assetTileLabelFontSize,
              lineHeight: 1,
            }}
          >
            {asset.title ?? asset.originalName}
          </Typography.Text>
        </div>
      </div>
      {/*
        * One row, always: the type gives way and ends in an ellipsis rather than pushing the delete
        * button onto a line of its own. No background of its own either -- the row is part of the
        * tile, so it shows the tile's surface, selected or not, in the light mode and the dark one.
        */}
      {showTypeLabel || showDeleteAction ? (
        <Flex
          align="center"
          justify="space-between"
          gap={token.paddingXS}
          style={{
            minHeight: token.controlHeightSM,
            paddingInline: compact ? token.paddingXS : token.paddingSM,
          }}
        >
          {showTypeLabel ? (
            <Typography.Text
              ellipsis={{ tooltip: resolvePhiMediaAssetTypeLabel(asset.kind, asset.contentType, asset.originalName) }}
              style={{
                display: "block",
                flex: "1 1 auto",
                minWidth: 0,
                color: token.colorText,
                fontSize: assetTileLabelFontSize,
              }}
            >
              {resolvePhiMediaAssetTypeLabel(asset.kind, asset.contentType, asset.originalName)}
            </Typography.Text>
          ) : <span />}
          {showDeleteAction && onDelete ? (
            <span
              style={{ flex: "none" }}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
            >
              {deleteConfirm ? (
                <PhiConfirmControl
                  title={deleteConfirm.title}
                  confirmLabel={deleteConfirm.confirmLabel}
                  cancelLabel={deleteConfirm.cancelLabel}
                  danger
                  disabled={disabled || deleting}
                  onConfirm={() => onDelete(asset)}
                >
                  <PhiButtonControl
                    ariaLabel={deleteLabel}
                    icon={<PhiIcon name="delete" size="inherit" />}
                    type="text"
                    size="small"
                    danger
                    loading={deleting}
                    disabled={disabled}
                    // The confirmation reacts to the press; this only keeps the button a live one.
                    onClick={() => undefined}
                  />
                </PhiConfirmControl>
              ) : (
                <PhiButtonControl
                  ariaLabel={deleteLabel}
                  icon={<PhiIcon name="delete" size="inherit" />}
                  type="text"
                  size="small"
                  danger
                  loading={deleting}
                  disabled={disabled}
                  onClick={() => onDelete(asset)}
                />
              )}
            </span>
          ) : null}
        </Flex>
      ) : null}
    </div>
  );
}

export type PhiMediaAssetCollectionSkeletonControlProps = Pick<
  PhiCollectionLayoutControlProps,
  "mode" | "gap" | "minColumnWidth"
> & {
  active?: boolean;
  count?: number;
  size?: PhiControlSize;
};

export function PhiMediaAssetCollectionSkeletonControl({
  mode,
  gap,
  minColumnWidth,
  active = true,
  count = 10,
  size = "medium",
}: PhiMediaAssetCollectionSkeletonControlProps) {
  const { token } = usePhiConfig();
  const compact = size === "small";
  const items = Array.from({ length: count }, (_, index) => (
    <div
      key={index}
      style={{
        border: resolvePhiThemeBorderLine(token.colorBorderSecondary),
        // Same corner as the tile it stands in for, or the placeholder changes shape on arrival.
        borderRadius: "var(--phi-surface-radius)",
        overflow: "hidden",
        background: token.colorBgContainer,
        width: "100%",
        minWidth: 0,
        position: "relative",
        isolation: "isolate",
      }}
    >
      <div
        style={{
          width: "100%",
          minWidth: 0,
          aspectRatio: "1 / 1",
        }}
      >
        <PhiSkeletonControl
          presentation="input"
          active={active}
          fill
          style={{ display: "block", maxWidth: "100%", borderRadius: 0 }}
        />
      </div>
      <Flex
        style={{
          minHeight: token.controlHeightSM,
          paddingInline: compact ? token.paddingXS : token.paddingSM,
        }}
        align="center"
        justify="space-between"
        gap={token.paddingXS}
      >
        <PhiSkeletonControl
          presentation="input"
          active={active}
          size="small"
          style={{
            width: "55%",
            minWidth: 0,
            height: token.fontSizeSM * token.lineHeightSM,
          }}
        />
        <PhiSkeletonControl
          presentation="button"
          active={active}
          size="small"
          shape="circle"
          style={{
            width: token.controlHeightSM,
            minWidth: token.controlHeightSM,
            height: token.controlHeightSM,
          }}
        />
      </Flex>
    </div>
  ));

  return (
    <PhiCollectionLayoutControl
      mode={mode}
      gap={gap}
      minColumnWidth={minColumnWidth}
      items={items}
    />
  );
}
