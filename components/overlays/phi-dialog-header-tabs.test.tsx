// @vitest-environment happy-dom
import { act, createElement, type CSSProperties, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PHI_SPACE } from "../../theme/antd-css-var-contract";
import { PhiDrawerControlAdapter } from "../controls/phi-drawer-control-adapter";
import { PhiDialogHeaderControl } from "../controls/phi-dialog-header-control";
import { dialogHeaderNeedsSecondRow } from "../controls/phi-dialog-header-geometry";
import { PhiDialogHeaderTabsProvider } from "./phi-dialog-header-tabs-context";
import { PhiTabBarWidgetClient } from "../widgets/client/stack-tabs";
import { createPhiPresetCmsInstanceIdMap } from "../../types/cms-instance-id";
import { createPhiSignalAddress } from "../../types/signals";

const ids = createPhiPresetCmsInstanceIdMap({ domain: "page", ownerModuleId: "@phis/ui/modules/header-test", presetKey: "header-test" }, ["tabs", "body"]);
const fixture = vi.hoisted(() => ({ receiver: "", observers: [] as Array<() => void> }));
vi.mock("../runtime/runtime-signal-identity", () => ({ usePhiSignalIdentity: () => ({ receiver: fixture.receiver }) }));
vi.mock("../widgets/client/shared/phi-choice-controller", () => ({ usePhiStackChoiceController: () => ({ options: [{ value: "0", label: "First" }], value: "0", publish: () => {} }) }));
vi.mock("antd", () => ({
  Drawer: (props: { title: ReactNode; closable: false | { placement: string }; styles: { close: CSSProperties; header: CSSProperties } }) => createElement("section", {
    role: "dialog", "data-close-placement": props.closable ? props.closable.placement : "none",
    "data-close-top": props.styles.close.top, "data-header-border": props.styles.header.borderBlockEnd,
  }, props.title),
  Tabs: (props: { centered?: boolean; "aria-label"?: string }) => createElement("div", { "data-centered": String(props.centered), "data-navigation-label": props["aria-label"] }) }));
let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  fixture.observers = [];
  fixture.receiver = createPhiSignalAddress("cms", ids.tabs);
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { fixture.observers.push(callback); }
    observe() {} disconnect() {}
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
const render = (node: ReactNode) => act(async () => root.render(node));
const resize = () => act(async () => fixture.observers.forEach((notify) => notify()));

describe("canonical Header geometry", () => {
  const geometry = { width: 800, titleWidth: 100, tabsWidth: 300, closeWidth: 40, inset: 20, gap: 20 };
  it("uses the complete Header centre and handles title and close collisions symmetrically", () => {
    expect(dialogHeaderNeedsSecondRow(geometry)).toBe(false);
    expect(dialogHeaderNeedsSecondRow({ ...geometry, titleWidth: 250 })).toBe(true);
    expect(dialogHeaderNeedsSecondRow({ ...geometry, closeWidth: 250 })).toBe(true);
    expect(dialogHeaderNeedsSecondRow({ ...geometry, width: 580 })).toBe(false);
    expect(dialogHeaderNeedsSecondRow({ ...geometry, width: 579 })).toBe(true);
  });
  it("recalculates on resize and translated intrinsic content without oscillating between rows", async () => {
    await render(createElement("section", { role: "dialog" },
      createElement("button", { className: "ant-modal-close" }, "Close"),
      createElement(PhiDialogHeaderControl, { title: "Title", header: createElement("div", { className: "ant-tabs-nav-list" }, "Tabs") })));
    const header = container.querySelector<HTMLElement>("[data-phi-dialog-header-rows]")!;
    const title = container.querySelector<HTMLElement>("[data-phi-dialog-header-title]")!;
    const nav = container.querySelector<HTMLElement>(".ant-tabs-nav-list")!;
    const close = container.querySelector<HTMLElement>("button")!;
    let width = 800, titleWidth = 100, rtl = false;
    header.style.columnGap = "20px";
    header.getBoundingClientRect = () => ({ width, left: 0, right: width }) as DOMRect;
    close.getBoundingClientRect = () => ({ left: rtl ? 0 : width - 40, right: rtl ? 40 : width }) as DOMRect;
    Object.defineProperty(title, "scrollWidth", { get: () => titleWidth });
    Object.defineProperty(nav, "scrollWidth", { get: () => 300 });
    await resize();
    expect(header.dataset.phiDialogHeaderRows).toBe("1");
    rtl = true;
    header.style.direction = "rtl";
    await resize();
    expect(header.dataset.phiDialogHeaderRows).toBe("1");
    titleWidth = 250;
    await resize();
    expect(header.dataset.phiDialogHeaderRows).toBe("2");
    await resize();
    expect(header.dataset.phiDialogHeaderRows).toBe("2");
    width = 1000;
    await resize();
    expect(header.dataset.phiDialogHeaderRows).toBe("1");
  });
  it("passes centred navigation and the translated binding label to the bound control", async () => {
    await render(createElement(PhiDialogHeaderTabsProvider, { binding: { tabsWidgetId: ids.tabs, stackLayoutNodeId: ids.body, label: "Bereiche" } }, createElement(PhiTabBarWidgetClient, {})));
    expect(container.querySelector("[data-centered=true]")?.getAttribute("data-navigation-label")).toBe("Bereiche");
    fixture.receiver = createPhiSignalAddress("cms", ids.body);
    await render(createElement(PhiDialogHeaderTabsProvider, { binding: { tabsWidgetId: ids.tabs, stackLayoutNodeId: ids.body, label: "Bereiche" } }, createElement(PhiTabBarWidgetClient, {})));
    expect(container.querySelector("[data-centered=undefined]")).not.toBeNull();
  });
});


it("uses the canonical Drawer Header only for a binding and leaves other Drawers' close placement alone", async () => {
  const drawer = createElement(PhiDrawerControlAdapter, { open: true, placement: "right", title: "Drawer", header: createElement("div", null, "Navigation") });
  await render(createElement(PhiDialogHeaderTabsProvider, { binding: { tabsWidgetId: ids.tabs, stackLayoutNodeId: ids.body, label: "Sections" } }, drawer));
  expect(container.querySelector("[data-phi-dialog-header-rows]")).not.toBeNull();
  expect(container.querySelector("[data-close-placement=end]")).not.toBeNull();
  expect(container.querySelector("[data-header-border='0']")).not.toBeNull();
  expect(container.querySelector("section")?.getAttribute("data-close-top")).toBe(PHI_SPACE.xs);
  await render(drawer);
  expect(container.querySelector("[data-phi-dialog-header-rows]")).toBeNull();
  expect(container.querySelector("[data-close-placement=start]")).not.toBeNull();
  expect(container.querySelector("section")?.getAttribute("data-close-top")).toBe("50%");
});


it("does not reserve a second row before Stack metadata supplies navigation", async () => {
  await render(createElement(PhiDialogHeaderControl, { title: "Sections", header: null }));
  expect(container.querySelector<HTMLElement>("[data-phi-dialog-header-rows]")?.dataset.phiDialogHeaderRows).toBe("1");
});
