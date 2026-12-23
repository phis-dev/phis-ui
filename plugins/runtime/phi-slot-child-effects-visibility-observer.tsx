"use client";

import { useEffect, useRef } from "react";

import { observePhiVisibility } from "./phi-visibility-observation";

export function PhiSlotChildEffectsVisibilityObserver({
  once,
}: {
  once: boolean;
}) {
  const markerRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const marker = markerRef.current;
    const target = marker?.parentElement;
    if (!target || typeof IntersectionObserver === "undefined") {
      target?.setAttribute("data-phi-effects-state", "running");
      return undefined;
    }

    let hasRun = false;
    const startAnimation = () => {
      if (once && hasRun) {
        return;
      }

      hasRun = true;
      target.setAttribute("data-phi-effects-state", "idle");
      void target.offsetWidth;
      target.setAttribute("data-phi-effects-state", "running");
    };

    target.setAttribute("data-phi-effects-state", "idle");

    return observePhiVisibility(target, {
      once,
      onVisible: startAnimation,
      onHidden: () => target.setAttribute("data-phi-effects-state", "idle"),
    });
  }, [once]);

  return <span ref={markerRef} hidden data-phi-effects-visibility-observer="true" />;
}
