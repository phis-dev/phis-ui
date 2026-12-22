"use client";

import { useEffect, useState } from "react";

/**
 * Whether the reader asked for no movement. `false` on the server and on the first client pass, read in
 * an effect so the server's markup and the browser's hydration agree.
 */
export function usePhiReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return reducedMotion;
}
