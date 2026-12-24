"use client";

import { useEffect } from "react";

/**
 * Says on a frame that may scroll (`data-phi-slot-scroll`) whether its content fits. A box whose overflow
 * is not `visible` cuts shadows and focus rings at its edge, so a frame with nothing to scroll gives the
 * overflow up again (`styles/layout.css`). Reads `scrollWidth`, which counts overflow either way.
 */
export function usePhiSlotChildScrollFit(frame: HTMLElement | null) {
  useEffect(() => {
    if (!frame || !frame.hasAttribute("data-phi-slot-scroll")) return undefined;
    const measure = () => {
      frame.toggleAttribute("data-phi-slot-fits", frame.scrollWidth <= frame.clientWidth);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    for (const child of frame.children) observer.observe(child);
    measure();
    return () => observer.disconnect();
  });
}
