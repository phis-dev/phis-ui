import type { CSSProperties, ReactNode } from "react";

import { PHI_LAYOUT_SURFACE_RADIUS } from "../layouts/phi-layout-contract";
import { resolvePhiCmsPageBandFrameInsetPadding } from "../../helpers/region-band-frame";
import { resolvePhiSurfaceStyle } from "../../helpers/surface-style";
import { PhiSurfaceTone } from "../surface/phi-surface-tone";
import type { PhiCmsPageBandFrame } from "../../types/cms-presets";

/**
 * A Page band's frame as the Builder draws it (SHELL.md "The Shell's frame for a Page band"): the inset
 * around the card, the card with the frame's Surface and minimum height, and whatever stands in it.
 *
 * Without children it is the empty card the Shells canvas puts at a Page band's place, a control's height
 * where the frame states no minimum. The paint stays on the card -- the Builder's drawing needs no ground
 * layer -- so a softened or moving picture is drawn still; the live band draws it as it is.
 */
export function PhiPageBandFramePreview({
  frame,
  band,
  children,
  style,
  cardStyle,
}: {
  frame: PhiCmsPageBandFrame;
  /** The band the frame stands around, for a test or a stylesheet to find it. */
  band: "header_bottom" | "footer_top";
  children?: ReactNode;
  style?: CSSProperties;
  cardStyle?: CSSProperties;
}) {
  const surface = resolvePhiSurfaceStyle(frame.surface, { cornerFallback: PHI_LAYOUT_SURFACE_RADIUS, groundLayer: false });
  return (
    <div
      data-phi-page-band-frame-preview={band}
      style={{ boxSizing: "border-box", width: "100%", padding: resolvePhiCmsPageBandFrameInsetPadding(frame), ...style }}
    >
      <div
        className={surface.className}
        style={{
          boxSizing: "border-box",
          ...surface.style,
          minHeight: frame.minHeight ? `${frame.minHeight}px` : children == null ? "var(--phi-control-height, 32px)" : undefined,
          ...cardStyle,
        }}
      >
        {children != null && frame.surface.tone ? <PhiSurfaceTone tone={frame.surface.tone}>{children}</PhiSurfaceTone> : children}
      </div>
    </div>
  );
}
