"use client";

/*
 * Ant Design's Image, behind `PhiLightboxImageControl`, which loads this file where a picture is drawn
 * with its lightbox. The primitive brings its preview -- the overlay, the toolbar, zoom and rotation --
 * whether or not a page shows one, so every page that draws a card or a picture would carry it.
 */

import { Image } from "antd";

import type { ReactNode } from "react";

import type { PhiLightboxImageControlProps } from "./phi-lightbox-image-control";

export function PhiLightboxImageControlAdapter({ src, previewSrc, alt, title, width, height, fill, style }: PhiLightboxImageControlProps) {
  /*
   * Ant Design sets `width` and `height` on its own wrapper. A picture that fills its box gives the wrapper the box's
   * size instead of the original's pixels, so the picture's `object-fit` has the box to fit into.
   */
  const frameWidth = fill ? "100%" : width;
  const frameHeight = fill ? (style?.height ?? "100%") : height;
  return <Image alt={alt} src={src} title={title} width={frameWidth} height={frameHeight} style={style} preview={previewSrc ? { src: previewSrc } : true} />;
}

export function PhiLightboxImageGroupControlAdapter({ children }: { children: ReactNode }) {
  return <Image.PreviewGroup>{children}</Image.PreviewGroup>;
}
