import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PhiDialogHeaderNavigationProvider } from "../controls/phi-dialog-header-navigation-context";
import { PhiTabsControl } from "../controls/phi-tabs-control";
import { createPhiPresetCmsInstanceIdMap } from "../../types/cms-instance-id";
import {
  phiDialogHeaderPanelId,
  phiDialogHeaderTabId,
  phiDialogHeaderTabsIdBase,
} from "./phi-dialog-header-tabs-context";

/*
 * A dialog's tabbed Header (OVERLAYS.md, "Structure", the tabbed Header): the Tab bar stands in the
 * Header and its panels are the Body Stack's slots, two nodes that talk only through their signals. The
 * roles and the ids that tie them are written on both sides from the binding: every tab controls its slot,
 * every slot is a tabpanel named by its tab (`phi-stack-layout-header-tabs.test.tsx`), and the bar's own,
 * empty panels are not drawn.
 */
const ids = createPhiPresetCmsInstanceIdMap({ domain: "page", ownerModuleId: "@phis/ui/modules/header-test", presetKey: "header-aria" }, ["tabs", "body"]);
const binding = { tabsWidgetId: ids.tabs, stackLayoutNodeId: ids.body, label: "Sections" };
const idBase = phiDialogHeaderTabsIdBase(binding);

function attribute(tag: string, name: string) {
  return new RegExp(`\\s${name}="([^"]*)"`, "u").exec(tag)?.[1] ?? null;
}

describe("the tabbed Header's tabs", () => {
  it("take the binding's ids and control the Stack's panels", () => {
    const markup = renderToStaticMarkup(
      <PhiDialogHeaderNavigationProvider label="Sections" idBase={idBase}>
        <PhiTabsControl
          className="phi-tab-bar"
          items={[{ key: "0", label: "General" }, { key: "1", label: "Access" }]}
          value="0"
        />
      </PhiDialogHeaderNavigationProvider>,
    );
    const tabs = [...markup.matchAll(/<[a-z]+[^>]*role="tab"[^>]*>/gu)].map((match) => match[0]);
    expect(tabs.map((tag) => attribute(tag, "id"))).toEqual([phiDialogHeaderTabId(idBase, 0), phiDialogHeaderTabId(idBase, 1)]);
    expect(tabs.map((tag) => attribute(tag, "aria-controls"))).toEqual([phiDialogHeaderPanelId(idBase, 0), phiDialogHeaderPanelId(idBase, 1)]);
    // The bar's own panels are empty and hidden by `phi-tab-bar--panels-elsewhere` (styles/root.css); none takes the Stack's ids.
    expect(markup).toContain("phi-tab-bar--panels-elsewhere");
    expect(markup).not.toContain(`id="${phiDialogHeaderPanelId(idBase, 0)}"`);
    // The navigation's name belongs to a group, the bar's root.
    expect(markup).toMatch(/<div[^>]*role="group"[^>]*aria-label="Sections"|<div[^>]*aria-label="Sections"[^>]*role="group"/u);
  });

  it("are an ordinary Tab bar outside a tabbed Header", () => {
    const markup = renderToStaticMarkup(createElement(PhiTabsControl, { items: [{ key: "0", label: "General" }], value: "0" }));
    expect(markup).not.toContain("phi-tab-bar--panels-elsewhere");
    expect(markup).not.toContain("role=\"group\"");
  });
});
