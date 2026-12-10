import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/*
 * The Stack's sequence -- its signals, its active slot -- is a harness far larger than the slots' roles;
 * the slot that is active and the block id are what the Stack reads from it here.
 */
vi.mock("./use-phi-sequence-layout", () => ({
  usePhiSequenceLayout: ({ layoutProps }: { layoutProps: { blockId: string } }) => ({
    blockId: layoutProps.blockId, style: {}, isEditMode: false, storedChrome: {}, activeIndex: 0, editor: {},
  }),
}));
vi.mock("../phi-layout-surface-box", () => ({
  PhiLayoutSurfaceBox: ({ children }: { children: unknown }) => createElement("div", null, children as never),
}));
vi.mock("../../root/phi-config-provider", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePhiConfig: () => ({ token: { motionDurationSlow: "0.3s", motionEaseOut: "ease-out", paddingXS: 8 } }),
}));

import { PhiStackLayout } from "./phi-stack-layout-client";
import { createPhiPresetCmsInstanceIdMap } from "../../../types/cms-instance-id";
import {
  PhiDialogHeaderTabsProvider,
  phiDialogHeaderPanelId,
  phiDialogHeaderTabId,
  phiDialogHeaderTabsIdBase,
} from "../../overlays/phi-dialog-header-tabs-context";

/*
 * The Stack a dialog's tabbed Header is bound to (OVERLAYS.md, "Structure", the tabbed Header): its slots
 * are the tabpanels of the Header's Tab bar, each named by its tab, with the ids the bar writes from the
 * same binding (`components/overlays/phi-dialog-header-tabs-aria.test.tsx`).
 */
const ids = createPhiPresetCmsInstanceIdMap({ domain: "page", ownerModuleId: "@phis/ui/modules/header-test", presetKey: "header-aria" }, ["tabs", "body"]);
const binding = { tabsWidgetId: ids.tabs, stackLayoutNodeId: ids.body, label: "Sections" };
const idBase = phiDialogHeaderTabsIdBase(binding);

function attribute(tag: string, name: string) {
  return new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1] ?? null;
}

describe("the bound Stack's slots", () => {
  const slots = [createElement("p", { key: "a" }, "General"), createElement("p", { key: "b" }, "Access")];
  const stack = (blockId: string) => createElement(PhiStackLayout, {
    blockId,
    layoutKind: "stack",
    slots,
    slotKeys: ["general", "access"],
    // Every slot drawn, so both panels are in the markup; the inactive one hidden.
    mountPolicy: "eager",
  } as never);

  it("are tabpanels named by their tabs", () => {
    const markup = renderToStaticMarkup(createElement(PhiDialogHeaderTabsProvider, { binding }, stack(ids.body)));
    const panels = [...markup.matchAll(/<div[^>]*role="tabpanel"[^>]*>/gu)].map((match) => match[0]);
    expect(panels.map((tag) => attribute(tag, "id"))).toEqual([phiDialogHeaderPanelId(idBase, 0), phiDialogHeaderPanelId(idBase, 1)]);
    expect(panels.map((tag) => attribute(tag, "aria-labelledby"))).toEqual([phiDialogHeaderTabId(idBase, 0), phiDialogHeaderTabId(idBase, 1)]);
  });

  it("are no tabpanels in a Stack the binding does not name", () => {
    const markup = renderToStaticMarkup(createElement(PhiDialogHeaderTabsProvider, { binding }, stack(ids.tabs)));
    expect(markup).not.toContain("tabpanel");
  });
});
