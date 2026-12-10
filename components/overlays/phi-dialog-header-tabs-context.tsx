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

/*
 * The ids that tie the Header's Tab bar to the Body's Stack (OVERLAYS.md, "Structure", the tabbed Header). The two are
 * separate nodes in separate zones and talk only through their signals, so Ant Design's own panels stay
 * empty in the Header and the Stack's slots are the panels. Both sides name them from the binding, in
 * Ant Design's own pattern -- `<base>-tab-<key>` and `<base>-panel-<key>`, the key being the slot's
 * index, which is the Tab's value -- so every tab says which panel it controls and every panel which tab
 * names it.
 */
export function phiDialogHeaderTabsIdBase(binding: PhiDialogHeaderTabsBinding) {
  return `phi-dialog-tabs-${binding.tabsWidgetId}`;
}
export function phiDialogHeaderTabId(idBase: string, slotIndex: number) {
  return `${idBase}-tab-${slotIndex}`;
}
export function phiDialogHeaderPanelId(idBase: string, slotIndex: number) {
  return `${idBase}-panel-${slotIndex}`;
}
