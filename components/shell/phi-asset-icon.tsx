"use client";

import Image from "next/image";

import { usePhiNearViewport } from "../motion/use-phi-near-viewport";

/** An `asset:` icon: a picture from the Site's own files, at the icon's size. */
export function PhiAssetIcon({ path, size }: { path: string; size: number | string }) {
  /*
   * Eager once measured near the viewport, as `PhiImageControl`'s picture: a streamed page meets the icon
   * hidden first, and the browser's own lazy loading may then wait for a scroll.
   */
  const { ref, near } = usePhiNearViewport<HTMLImageElement>();
  const src = path.startsWith("/") ? path : `/${path}`;
  return typeof size === "number" ? (
    <Image ref={ref} src={src} alt="" width={size} height={size} loading={near ? "eager" : undefined} aria-hidden="true" />
  ) : (
    <span
      aria-hidden="true"
      style={{
        display: "inline-flex",
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <img
        src={src}
        alt=""
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
        }}
      />
    </span>
  );
}
