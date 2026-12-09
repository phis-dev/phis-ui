"use client";

import { createContext, useContext, type ReactNode } from "react";
const NavigationLabel = createContext<string | null>(null);
export function PhiDialogHeaderNavigationProvider({ label, children }: { label: string | null; children: ReactNode }) {
  return <NavigationLabel.Provider value={label}>{children}</NavigationLabel.Provider>;
}
export function usePhiDialogHeaderNavigationLabel() { return useContext(NavigationLabel); }
