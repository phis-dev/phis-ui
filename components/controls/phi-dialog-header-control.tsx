"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PHI_CONTROL, PHI_SPACE } from "../../theme/antd-css-var-contract";
import { dialogHeaderNeedsSecondRow } from "./phi-dialog-header-geometry";

const MIN_BLOCK_SIZE = `calc(${PHI_CONTROL.md} + ${PHI_SPACE.xs} + ${PHI_SPACE.xs})`;

/** The canonical tabbed Overlay Header. Not a new CMS node or a public Control entry point. */
export function PhiDialogHeaderControl({ title, header }: { title: ReactNode; header: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  // Before geometry is available, separate rows keep the title and navigation reachable.
  const [twoRows, setTwoRows] = useState(true);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let disposed = false;
    const observed = new Set<Element>();
    const resize = new ResizeObserver(measure);
    function measure() {
      if (disposed || !root) return;
      const nav = root.querySelector<HTMLElement>(".ant-tabs-nav-list");
      const close = root.closest("[role=dialog]")?.querySelector<HTMLElement>(".ant-modal-close, .ant-drawer-close");
      for (const element of [root, titleRef.current, nav, close]) {
        if (element && !observed.has(element)) { observed.add(element); resize.observe(element); }
      }
      const rect = root.getBoundingClientRect();
      if (!nav) { setTwoRows(false); return; }
      if (rect.width <= 0) return;
      const style = getComputedStyle(root);
      const gap = Number.parseFloat(style.columnGap) || 0;
      const inset = gap;
      const closeRect = close?.getBoundingClientRect();
      const next = dialogHeaderNeedsSecondRow({
        width: rect.width,
        titleWidth: titleRef.current?.scrollWidth ?? 0,
        // The list keeps its natural width while Ant clips the surrounding nav wrap for overflow.
        tabsWidth: nav.scrollWidth,
        closeWidth: closeRect ? Math.max(0, style.direction === "rtl"
          ? closeRect.right - rect.left
          : rect.right - closeRect.left) : 0,
        inset, gap,
      });
      setTwoRows((current) => current === next ? current : next);
    }
    const mutation = new MutationObserver(measure);
    mutation.observe(root, { subtree: true, childList: true, characterData: true });
    document.fonts?.addEventListener("loadingdone", measure);
    void document.fonts?.ready.then(measure);
    measure();
    return () => {
      disposed = true;
      resize.disconnect();
      mutation.disconnect();
      document.fonts?.removeEventListener("loadingdone", measure);
    };
  }, []);
  return (
    <div ref={rootRef} data-phi-dialog-header-rows={twoRows ? 2 : 1} style={{
      display: "grid", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0, width: "100%",
      minBlockSize: MIN_BLOCK_SIZE, columnGap: PHI_SPACE.base,
    }}>
      {title == null ? null : <div style={{
        gridArea: "1 / 1", minBlockSize: MIN_BLOCK_SIZE, alignSelf: "center", display: "flex", alignItems: "center",
        minWidth: 0, marginInlineStart: PHI_SPACE.base,
        marginInlineEnd: `calc(${PHI_CONTROL.md} + ${PHI_SPACE.xs} + ${PHI_SPACE.base})`,
        pointerEvents: "none", zIndex: 1,
      }}>
        <div ref={titleRef} data-phi-dialog-header-title style={{ width: "max-content", maxWidth: "100%", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</div>
      </div>}
      <div data-phi-dialog-header-navigation style={{ gridArea: twoRows ? "2 / 1" : "1 / 1", minWidth: 0, minBlockSize: MIN_BLOCK_SIZE, display: "flex", alignItems: "flex-end" }}>{header}</div>
    </div>
  );
}
