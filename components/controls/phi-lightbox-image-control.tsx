"use client";

import { lazy, Suspense, type CSSProperties, type ReactNode } from "react";

export type PhiLightboxImageControlProps = {
  src: string;
  /**
   * The address the enlarged view shows where it is not the drawn picture's own, such as the original
   * behind a thumbnail. Fetched only once the view is opened.
   */
  previewSrc?: string;
  alt: string;
  title?: string;
  width?: number;
  height?: number;
  style?: CSSProperties;
};

const PhiLightboxImageControlAdapter = lazy(() =>
  import("./phi-lightbox-image-control-adapter")
    .then((module) => ({ default: module.PhiLightboxImageControlAdapter })));

const PhiLightboxImageGroupControlAdapter = lazy(() =>
  import("./phi-lightbox-image-control-adapter")
    .then((module) => ({ default: module.PhiLightboxImageGroupControlAdapter })));

/**
 * An image that opens larger over the page when clicked.
 *
 * Only for that: an image that is just shown is an `<img>` or `next/image` in the Widget that places it.
 * The lightbox is what needs a primitive -- the overlay, the zoom, the close -- and so it is a Control.
 * Until the primitive has loaded, the picture stands there plainly, at the same size.
 */
export function PhiLightboxImageControl(props: PhiLightboxImageControlProps) {
  const { src, alt, title, width, height, style } = props;
  return (
    <Suspense fallback={<img alt={alt} src={src} title={title} width={width} height={height} style={style} />}>
      <PhiLightboxImageControlAdapter {...props} />
    </Suspense>
  );
}

/**
 * Lightbox images that page through one another: the enlarged view of any `PhiLightboxImageControl`
 * placed inside steps to its siblings. Until the primitive has loaded the pictures stand there plainly.
 */
export function PhiLightboxImageGroupControl({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <PhiLightboxImageGroupControlAdapter>{children}</PhiLightboxImageGroupControlAdapter>
    </Suspense>
  );
}
