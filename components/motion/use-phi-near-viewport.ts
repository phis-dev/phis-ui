"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/** How far outside the viewport a box still counts as near: one viewport height above and below. */
const PHI_NEAR_VIEWPORT_ROOT_MARGIN = "100% 0px 100% 0px";

/**
 * Whether a box is within a viewport height of the viewport: its top is above the viewport's bottom
 * plus the lookahead, and its bottom below the top minus it. An empty box (nothing laid out yet) is not
 * near, so a hidden one does not load what it will not show.
 */
export function isPhiBoxNearViewport(
  rect: { top: number; bottom: number; width: number; height: number },
  viewportHeight: number,
  lookahead: number = viewportHeight,
): boolean {
  if (rect.width <= 0 && rect.height <= 0) {
    return false;
  }
  return rect.top < viewportHeight + lookahead && rect.bottom > -lookahead;
}

/**
 * Whether the box the ref is on is, or has been, within a viewport height of the viewport.
 *
 * It is `false` on the server and in the first client render, so the markup is the same for both; an
 * effect then measures once, which makes a box already in view (the top of a page) near at once, and
 * an IntersectionObserver with a viewport of lookahead takes over for the rest. Near stays near: a
 * picture that was asked for is not taken back. Where there is no IntersectionObserver the answer is
 * `true`, since nothing can say when to wait.
 *
 * This is not native `loading="lazy"`: that decides by the picture's own box, which on a track is off to
 * the side, and lookahead pictures would flash empty while paging.
 */
export function usePhiNearViewport<Element extends HTMLElement>(): { ref: RefObject<Element | null>; near: boolean } {
  const ref = useRef<Element | null>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (near) {
      return undefined;
    }
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return undefined;
    }
    if (isPhiBoxNearViewport(node.getBoundingClientRect(), window.innerHeight)) {
      setNear(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: PHI_NEAR_VIEWPORT_ROOT_MARGIN },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [near]);

  return { ref, near };
}
