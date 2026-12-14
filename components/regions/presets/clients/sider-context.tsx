"use client";

import type { ReactNode } from "react";
import { createContext, useContext, useMemo } from "react";

export type PhiSiderContextValue = {
  collapsed: boolean;
  collapsedWidth?: number | string;
  /**
   * The start of the Sider's collapse bar, where a Widget may place something beside the collapse button.
   *
   * `undefined` is a Sider without a bar (not collapsible), `null` a bar that has not mounted yet. A
   * Widget portals into the element and draws nothing in either of the other cases.
   */
  collapseBarStart?: HTMLElement | null;
};

const PhiSiderContext = createContext<PhiSiderContextValue | null>(null);

export function PhiSiderContextProvider({
  value,
  children,
}: {
  value: PhiSiderContextValue;
  children: ReactNode;
}) {
  // One object while its fields hold, whatever object the caller wrote: the readers render for a change, not for a render.
  const held = useMemo<PhiSiderContextValue>(
    () => ({
      collapsed: value.collapsed,
      collapsedWidth: value.collapsedWidth,
      collapseBarStart: value.collapseBarStart,
    }),
    [value.collapsed, value.collapsedWidth, value.collapseBarStart],
  );
  return <PhiSiderContext.Provider value={held}>{children}</PhiSiderContext.Provider>;
}

export function usePhiSiderContext() {
  return useContext(PhiSiderContext);
}
