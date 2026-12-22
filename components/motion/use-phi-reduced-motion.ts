"use client";

import { useEffect, useState } from "react";

const PHI_REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Whether the reader asks for no movement right now, for code that acts once; `false` on the server. */
export function readPhiReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.(PHI_REDUCED_MOTION_QUERY).matches === true;
}

/**
 * Whether the reader asked for no movement. `false` on the server and on the first client pass, read in
 * an effect so the server's markup and the browser's hydration agree.
 */
export function usePhiReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia(PHI_REDUCED_MOTION_QUERY);
    const sync = () => setReducedMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return reducedMotion;
}
