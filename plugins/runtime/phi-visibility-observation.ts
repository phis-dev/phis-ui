const PHI_EFFECTS_VISIBLE_BOTTOM_OFFSET_PX = 30;

function isEntryVisibleEnough(entry: IntersectionObserverEntry) {
  if (!entry.isIntersecting) {
    return false;
  }

  const viewportTop = 0;
  const viewportBottom = window.innerHeight;
  const visiblePastBottomOffset = viewportBottom - entry.boundingClientRect.top;
  if (visiblePastBottomOffset < PHI_EFFECTS_VISIBLE_BOTTOM_OFFSET_PX) {
    return false;
  }

  const visibleBlockSize = Math.max(
    0,
    Math.min(entry.boundingClientRect.bottom, viewportBottom) -
      Math.max(entry.boundingClientRect.top, viewportTop),
  );
  const targetBlockSize = Math.max(0, entry.boundingClientRect.height);
  if (targetBlockSize === 0) {
    return false;
  }

  const requiredBlockSize = Math.min(PHI_EFFECTS_VISIBLE_BOTTOM_OFFSET_PX, targetBlockSize);

  return visibleBlockSize >= requiredBlockSize;
}

/**
 * Calls `onVisible` when enough of the target is in the viewport, and `onHidden` when it is not while
 * `once` is off.
 *
 * An IntersectionObserver reports only when a threshold is crossed. A Block that has no height yet when
 * it is first looked at (streamed, its frame not sized) counts as fully intersecting, so growing in full
 * view crosses nothing and would never be reported. While the target has not been seen, every change of
 * its size therefore asks the observer anew, which answers with a fresh entry by the same rule.
 */
export function observePhiVisibility(
  target: Element,
  { once, onVisible, onHidden }: { once: boolean; onVisible: () => void; onHidden: () => void },
): () => void {
  let visible = false;
  let resizeObserver: ResizeObserver | null = null;

  const observer = new IntersectionObserver(
    (entries) => {
      // Entries queue up in order; only the last one says where the target is now.
      const entry = entries[entries.length - 1];
      if (!entry) {
        return;
      }

      visible = isEntryVisibleEnough(entry);
      if (visible) {
        onVisible();
        if (once) {
          disconnect();
        }
        return;
      }

      if (!once) {
        onHidden();
      }
    },
    {
      rootMargin: `0px 0px -${PHI_EFFECTS_VISIBLE_BOTTOM_OFFSET_PX}px 0px`,
      threshold: [0, 1],
    },
  );

  function disconnect() {
    observer.disconnect();
    resizeObserver?.disconnect();
  }

  observer.observe(target);

  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => {
      if (!visible) {
        observer.unobserve(target);
        observer.observe(target);
      }
    });
    resizeObserver.observe(target);
  }

  return disconnect;
}
