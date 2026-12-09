"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PhiDialogHeaderTabsBinding } from "../../types/cms-overlay";

const DialogHeaderTabsContext = createContext<PhiDialogHeaderTabsBinding | null>(null);

/** Presentation binding only. Stack selection and metadata continue to use their declared signals. */
export function PhiDialogHeaderTabsProvider({ binding, children }: {
  binding: PhiDialogHeaderTabsBinding | null;
  children?: ReactNode;
}) {
  return <DialogHeaderTabsContext.Provider value={binding}>{children}</DialogHeaderTabsContext.Provider>;
}
export function usePhiDialogHeaderTabs() { return useContext(DialogHeaderTabsContext); }
