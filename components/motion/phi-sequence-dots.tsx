"use client";

import type { CSSProperties } from "react";
import { usePhiConfig } from "../root/phi-config-provider";

/** One dot per page of a sequence; the current one is drawn long. */
export function PhiSequenceDots({
  pageStarts,
  currentPage,
  labels,
  ariaLabel,
  onSelect,
  style,
}: {
  /** The item each page starts at. */
  pageStarts: readonly number[];
  currentPage: number;
  /** What each dot is called, one per page. */
  labels: readonly string[];
  ariaLabel: string;
  onSelect: (start: number) => void;
  style?: CSSProperties;
}) {
  const { token } = usePhiConfig();
  return (
    <div role="group" aria-label={ariaLabel} style={{ display: "flex", justifyContent: "center", gap: token.marginXXS, ...style }}>
      {pageStarts.map((start, page) => (
        <button
          key={page}
          type="button"
          aria-label={labels[page]}
          aria-current={page === currentPage || undefined}
          onClick={() => onSelect(start)}
          style={{
            width: page === currentPage ? token.controlHeightXS : token.marginXS,
            height: token.marginXS,
            padding: 0,
            border: "none",
            cursor: "pointer",
            borderRadius: token.borderRadiusSM,
            background: page === currentPage ? token.colorPrimary : token.colorFill,
            transition: `width ${token.motionDurationMid}, background ${token.motionDurationMid}`,
          }}
        />
      ))}
    </div>
  );
}
