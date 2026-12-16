"use client";

import NextImage from "next/image";
import { useState, type CSSProperties, type KeyboardEvent } from "react";

import type { PhiImagePresentation } from "../media/image-presentation";
import { usePhiNearViewport } from "../motion/use-phi-near-viewport";
import { PhiLightboxImageControl } from "./phi-lightbox-image-control";
import { PhiZoomImageOverlay } from "./phi-zoom-image-overlay";

/**
 * Where a picture comes from, which decides what may be done with it.
 *
 * - `asset` -- the Site's own Media: `next/image` draws it, and its blur stands in while it loads.
 * - `trusted-url` -- a foreign address a Preset vouched for: `next/image` may draw it, but it has no blur
 *   of its own, so a plain placeholder stands in.
 * - `url` -- any other address: a plain `<img>`, with the same plain placeholder.
 */
export type PhiImageControlSource = "asset" | "trusted-url" | "url";

export type PhiImageControlProps = {
  /** The shared resolver's answer (`resolvePhiImagePresentation`): address, framing, intrinsic size. */
  presentation: PhiImagePresentation;
  source: PhiImageControlSource;
  alt: string;
  title?: string;
  /** The box the picture is drawn at, where it is not the presentation's own size. */
  width?: number | string | null;
  height?: number | string | null;
  /** The Asset's blur. Only an `asset` has one; an address on somebody else's server never does. */
  blurDataUrl?: string | null;
  /** Whether the optimiser may take the bytes -- a public Asset, and not an SVG original. */
  optimizable?: boolean;
  sizes?: string;
  preload?: boolean;
  /**
   * Whether the browser may wait with the bytes. Absent, the picture is lazy until its box is measured
   * near the viewport (`usePhiNearViewport`) and eager from then on, which is right for a picture in flow
   * and wrong on a track, where the next picture is off to the side and would load as it arrives; a
   * Gallery says `eager` for what its window is about to show.
   */
  loading?: "eager" | "lazy";
  /** Opens the picture larger over the page when clicked. */
  preview?: boolean;
  /**
   * Scales the picture to the viewport over the page when clicked, with nothing around it; another click
   * closes it. The plain counterpart of `preview`, which brings the lightbox's tools.
   */
  zoom?: boolean;
  /** The box around the picture: size, corners, mask. */
  style?: CSSProperties;
  /** Added to the picture's own style after the framing. */
  imageStyle?: CSSProperties;
};

function toCssSize(value: number | string | null | undefined) {
  if (typeof value === "number" && Number.isFinite(value)) return `${value}px`;
  if (typeof value === "string" && value.trim()) return value.trim();
  return undefined;
}

/**
 * One picture, drawn the way the house draws pictures.
 *
 * The framing is not decided here: `presentation` already says which bytes, how they meet the box and
 * where the focal point sits, so every surface that shows a picture -- the Image Widget, a card's cover
 * -- frames it alike. This decides only how it arrives: `next/image` where the source allows it, the
 * Asset's blur while an Asset loads, and a plain placeholder for everything else, because a foreign
 * picture has no blur and inventing one would mean fetching it twice. The placeholder goes once the
 * picture has loaded, so a transparent picture does not keep a grey ground behind it.
 *
 * `preview` hands the picture to `PhiLightboxImageControl`, the one place the lightbox lives.
 */
export function PhiImageControl({
  presentation,
  source,
  alt,
  title,
  width,
  height,
  blurDataUrl,
  optimizable = false,
  sizes,
  preload = false,
  loading,
  preview = false,
  zoom = false,
  style,
  imageStyle,
}: PhiImageControlProps) {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  /*
   * The browser's own `loading="lazy"` is not enough on its own. A page streams: its content arrives in a
   * hidden `<div>` and React moves it into place afterwards, so the browser first meets the picture with
   * no box, and a browser that decided then may not look again until the window scrolls -- a picture at
   * the top of the page stayed empty until then. Measured once the page is live, a picture near the
   * viewport turns eager, and that starts the load in every browser; one further down turns eager as the
   * lookahead reaches it. The server's markup stays lazy, so it is the same for both renders.
   */
  const { ref: boxRef, near } = usePhiNearViewport<HTMLDivElement>();
  const url = presentation.url;
  if (!url) {
    return null;
  }

  const drawnWidth = width ?? presentation.width;
  const drawnHeight = height ?? presentation.height;
  const blur = source === "asset" ? blurDataUrl ?? null : null;
  const loaded = loadedUrl === url;
  /*
   * A box of two numbers keeps their proportion rather than their height: where its column is narrower
   * than the width and `maxWidth` takes it in, the height comes down with it. A fixed height would stay
   * and leave the picture a tall strip, with air above and below what stands beside it.
   */
  const proportion = typeof drawnWidth === "number" && typeof drawnHeight === "number" && drawnWidth > 0 && drawnHeight > 0
    ? `${drawnWidth} / ${drawnHeight}`
    : undefined;
  const boxStyle: CSSProperties = {
    position: presentation.simulatedCropStyle ? "relative" : undefined,
    width: toCssSize(drawnWidth) ?? "100%",
    ...(proportion ? { height: "auto", aspectRatio: proportion } : { height: toCssSize(drawnHeight) }),
    maxWidth: "100%",
    lineHeight: 0,
    overflow: presentation.simulatedCropStyle ? "hidden" : undefined,
    ...(loaded || blur ? {} : { backgroundColor: "var(--phi-color-fill-quaternary)" }),
    ...(zoom ? { cursor: "zoom-in" } : {}),
    ...style,
  };
  // The box is what is clicked: the picture itself may be `next/image`, which hands out no handler of ours.
  const zoomTrigger = zoom
    ? {
        role: "button",
        tabIndex: 0,
        "aria-label": alt || title,
        onClick: () => setZoomed(true),
        onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          setZoomed(true);
        },
      } as const
    : {};
  const zoomOverlay = zoom ? (
    <PhiZoomImageOverlay open={zoomed} src={url} alt={alt} title={title} onClose={() => setZoomed(false)} />
  ) : null;
  const pictureStyle: CSSProperties = {
    objectFit: presentation.fit,
    objectPosition: presentation.objectPosition,
    display: "block",
    width: "100%",
    height: toCssSize(drawnHeight) ? "100%" : "auto",
    ...presentation.simulatedCropStyle,
    ...imageStyle,
  };
  const numericWidth = typeof drawnWidth === "number" ? drawnWidth : undefined;
  const numericHeight = typeof drawnHeight === "number" ? drawnHeight : undefined;
  const markLoaded = () => setLoadedUrl(url);
  // A picture the browser had before hydration has loaded already and fires no `load` any more.
  const noticeLoaded = (node: HTMLImageElement | null) => {
    if (node?.complete && node.naturalWidth > 0 && !loaded) markLoaded();
  };

  if (preview) {
    return (
      <div style={boxStyle} ref={boxRef}>
        <PhiLightboxImageControl
          alt={alt}
          src={url}
          title={title}
          width={numericWidth}
          height={numericHeight}
          fill
          style={pictureStyle}
        />
      </div>
    );
  }

  if (source !== "url" && numericWidth != null && numericHeight != null) {
    return (
      <div style={boxStyle} ref={boxRef} {...zoomTrigger}>
        <NextImage
          alt={alt}
          src={url}
          title={title}
          width={numericWidth}
          height={numericHeight}
          sizes={sizes?.trim() || undefined}
          unoptimized={!optimizable}
          placeholder={blur ? "blur" : undefined}
          blurDataURL={blur ?? undefined}
          preload={preload}
          // `preload` is eager already, and `next/image` refuses `loading` beside it.
          loading={loading ?? (preload || !near ? undefined : "eager")}
          onLoad={markLoaded}
          style={pictureStyle}
        />
        {zoomOverlay}
      </div>
    );
  }

  return (
    <div style={boxStyle} ref={boxRef} {...zoomTrigger}>
      <img
        alt={alt}
        src={url}
        title={title}
        width={numericWidth}
        height={numericHeight}
        loading={loading ?? (preload || near ? "eager" : "lazy")}
        ref={noticeLoaded}
        onLoad={markLoaded}
        style={pictureStyle}
      />
      {zoomOverlay}
    </div>
  );
}
