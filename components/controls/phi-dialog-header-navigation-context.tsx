"use client";

import { createContext, useContext, type ReactNode } from "react";

type DialogHeaderNavigation = {
  label: string | null;
  /**
   * The id base the Tab bar's tabs and the Stack's panels are named from (`phiDialogHeaderTabsIdBase`):
   * the panels are the Stack's slots in the Body, not Ant Design's, so the bar names them by these ids.
   */
  idBase: string | null;
};

const Navigation = createContext<DialogHeaderNavigation>({ label: null, idBase: null });

export function PhiDialogHeaderNavigationProvider({ label, idBase = null, children }: {
  label: string | null;
  idBase?: string | null;
  children: ReactNode;
}) {
  return <Navigation.Provider value={{ label, idBase }}>{children}</Navigation.Provider>;
}
export function usePhiDialogHeaderNavigationLabel() { return useContext(Navigation).label; }
export function usePhiDialogHeaderNavigationIdBase() { return useContext(Navigation).idBase; }
