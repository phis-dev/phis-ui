"use client";

import type { PhisThreadMessage } from "../../../../../types/threads";
import { PhiButtonControl } from "../../../../../components/controls/phi-button-control";
import { PhiFlexControl } from "../../../../../components/controls/phi-flex-control";
import { PhiLightboxImageControl, PhiLightboxImageGroupControl } from "../../../../../components/controls/phi-lightbox-image-control";
import { PhiImageAssetVariantKey } from "../../../../../constants/media";

/** The picture's height in the row. */
const THUMBNAIL_HEIGHT = 120;

/**
 * The files on one message: a picture as a thumbnail that opens larger, anything else as a link.
 *
 * An attachment has no address of its own -- its delivery policy is `Internal` -- so each `href` is the
 * message saying who may read it, and the thumbnail is the same address with `variant` asking for the
 * rendition. The Thumbnail is 256 x 256, which is twice the tile at 120 px for a high-density screen.
 * The enlarged view takes the original (`previewSrc`), fetched only when it opens, and pages through the message's pictures; a link opens in a new
 * tab so the conversation stays underneath.
 */
export function PhiThreadAttachments({ assets }: { assets: PhisThreadMessage["assets"] }) {
  if (assets.length === 0) return null;
  const pictures = assets.filter((asset) => asset.contentType.startsWith("image/"));
  const files = assets.filter((asset) => !asset.contentType.startsWith("image/"));
  return (
    <PhiFlexControl vertical gap="small">
      {pictures.length > 0 ? (
        <PhiLightboxImageGroupControl>
          <PhiFlexControl wrap gap="small">
            {pictures.map((asset) => (
              <PhiLightboxImageControl
                key={asset.assetId}
                src={`${asset.href}?variant=${PhiImageAssetVariantKey.Thumbnail}`}
                previewSrc={asset.href}
                alt={asset.fileName}
                title={asset.fileName}
                width={THUMBNAIL_HEIGHT}
                height={THUMBNAIL_HEIGHT}
                style={{ objectFit: "cover", borderRadius: "var(--phi-border-radius-sm)" }}
              />
            ))}
          </PhiFlexControl>
        </PhiLightboxImageGroupControl>
      ) : null}
      {files.length > 0 ? (
        <PhiFlexControl wrap gap="small">
          {files.map((asset) => (
            <PhiButtonControl key={asset.assetId} label={asset.fileName} type="link" href={asset.href} newTab />
          ))}
        </PhiFlexControl>
      ) : null}
    </PhiFlexControl>
  );
}
