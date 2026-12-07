import { describe, expect, it } from "vitest";

import type {
  PhiCmsContentWidgetNode,
  PhiCmsLayoutNode,
  PhiCmsOverlayNode,
  PhiCmsRegionNode,
  PhiResolvedCmsRenderableTree,
} from "../../types/cms";
import type { PhiRuntimeControllerSetting, PhiRuntimeModuleId } from "../../types/cms-plugins";
import { PHI_TOUR_RUNTIME_CONTROLLER_DEFINITION } from "./tour/controller/definition";
import {
  materializePhiRuntimeControllerSettings,
  selectPhiAreaRunControllerSettings,
  selectPhiPageAreaControllerSettings,
  type PhiRuntimeControllerUseIndex,
} from "../../components/runtime/runtime-controller-materialization";
import { selectPhiCmsAreaShellControllerSettings } from "../../components/cms/phi-cms-area-shell-use";
import { PhiCmsRegionType } from "../../constants/phi-cms";

/*
 * An `area` Controller runs where its Module is used, not on every Page of every Area its Module is active
 * in. The Shop's cart and checkout loaded on a landing page that sells nothing (2026-12-06): the shell
 * decides what runs for the whole Area, and a Page what it mounts for itself.
 */

const SHOP = "@acme/shop/modules/shop" as PhiRuntimeModuleId;
const STATUS = "@acme/status/modules/status" as PhiRuntimeModuleId;
const SHOP_CONTROLLER = "@acme/shop/modules/shop/controller/default";
const STATUS_CONTROLLER = "@acme/status/modules/status/controller/default";
const BASKET = "@acme/shop/modules/shop/widgets/basket";
const SHOP_LAYOUT = "@acme/shop/modules/shop/layouts/shelf";
const BUTTON = "@phis/ui/modules/core/widgets/button";
const SHOP_ADDRESS = `controller:${SHOP_CONTROLLER}:default`;

const index: PhiRuntimeControllerUseIndex = {
  installedOwnerModuleIdByWidgetType: new Map([[BASKET, SHOP]]),
  installedOwnerModuleIdByLayoutType: new Map([[SHOP_LAYOUT, SHOP]]),
  ownerModuleIdByControllerType: new Map([[SHOP_CONTROLLER, SHOP], [STATUS_CONTROLLER, STATUS]]),
  controllerDescriptorsByType: new Map([
    [SHOP_CONTROLLER, { allowedMountScopes: ["area", "page"] }],
    // Allows only `area`: there is nowhere else for it to run, so it runs for the whole Area.
    [STATUS_CONTROLLER, { allowedMountScopes: ["area"] }],
  ]),
};

const AREA_SETTINGS: readonly PhiRuntimeControllerSetting[] = [
  { type: SHOP_CONTROLLER, instanceKey: "default", mountScope: "area", enabled: true },
  { type: STATUS_CONTROLLER, instanceKey: "default", mountScope: "area", enabled: true },
];

function tree({
  widgets = [],
  layouts = [],
  controllerSettings = [],
}: {
  widgets?: readonly { widgetType: string; config?: Record<string, unknown> }[];
  layouts?: readonly { widgetType: string; config?: Record<string, unknown> }[];
  controllerSettings?: readonly PhiRuntimeControllerSetting[];
} = {}): PhiResolvedCmsRenderableTree {
  return {
    regions: [],
    overlays: [],
    layoutNodes: layouts.map((layout, position) => ({
      id: `a:layout-${position}`,
      parentLayoutNodeId: null,
      config: {},
      ...layout,
    }) as unknown as PhiCmsLayoutNode),
    contentWidgets: widgets.map((widget, position) => ({
      id: `a:widget-${position}`,
      parentLayoutNodeId: "a:layout",
      config: {},
      ...widget,
    }) as unknown as PhiCmsContentWidgetNode),
    controllerSettings: [...controllerSettings],
  };
}

const types = (settings: readonly PhiRuntimeControllerSetting[]) =>
  settings.map(({ type, mountScope }) => `${mountScope}:${type}`);

describe("which `area` Controllers the Area runs", () => {
  it("is none of a Module its shell does not use, only those that allow nothing but `area`", () => {
    expect(types(selectPhiAreaRunControllerSettings({
      tree: tree({ widgets: [{ widgetType: BUTTON }] }),
      settings: AREA_SETTINGS,
      index,
    }))).toEqual([`area:${STATUS_CONTROLLER}`]);
    expect(types(selectPhiAreaRunControllerSettings({ tree: null, settings: AREA_SETTINGS, index })))
      .toEqual([`area:${STATUS_CONTROLLER}`]);
  });

  it("is the Module's whose Widget or Layout the shell holds: a cart badge in the Header", () => {
    for (const shell of [
      tree({ widgets: [{ widgetType: BASKET }] }),
      tree({ layouts: [{ widgetType: SHOP_LAYOUT }] }),
    ]) {
      expect(types(selectPhiAreaRunControllerSettings({ tree: shell, settings: AREA_SETTINGS, index })))
        .toEqual([`area:${SHOP_CONTROLLER}`, `area:${STATUS_CONTROLLER}`]);
    }
  });

  it("is the Module whose Controller the shell configures or sends to", () => {
    const routed = tree({
      widgets: [{
        widgetType: BUTTON,
        config: { signalRoutes: { emits: [{ routeKey: "buy", channel: "cart", action: "activate", receiver: SHOP_ADDRESS }] } },
      }],
    });
    const configured = tree({
      controllerSettings: [{ type: SHOP_CONTROLLER, instanceKey: "default", mountScope: "area", config: {} }],
    });
    for (const shell of [routed, configured]) {
      expect(types(selectPhiAreaRunControllerSettings({ tree: shell, settings: AREA_SETTINGS, index })))
        .toContain(`area:${SHOP_CONTROLLER}`);
    }
  });
});

describe("which `area` Controllers a Page mounts for itself", () => {
  const areaRunSettings = selectPhiAreaRunControllerSettings({ tree: tree(), settings: AREA_SETTINGS, index });

  it("is nothing on a Page that does not use the Module: the landing page loads no Shop", () => {
    const landing = tree({ widgets: [{ widgetType: BUTTON, config: { label: "Start" } }] });
    expect(selectPhiPageAreaControllerSettings({ tree: landing, settings: AREA_SETTINGS, areaRunSettings, index }))
      .toEqual([]);
    expect(materializePhiRuntimeControllerSettings({
      tree: landing,
      ownerMountScope: "page",
      widgetPluginsByType: new Map(),
      baseSettings: selectPhiPageAreaControllerSettings({ tree: landing, settings: AREA_SETTINGS, areaRunSettings, index }),
      enclosingSettings: areaRunSettings,
      activeControllerTypes: [SHOP_CONTROLLER, STATUS_CONTROLLER],
    })).toEqual([]);
  });

  it("is the Module's Controller at `page` scope where the Page uses it and the Area does not run it", () => {
    for (const page of [
      tree({ widgets: [{ widgetType: BASKET }] }),
      tree({ widgets: [{ widgetType: BUTTON, config: { command: { receiver: SHOP_ADDRESS } } }] }),
    ]) {
      expect(types(selectPhiPageAreaControllerSettings({ tree: page, settings: AREA_SETTINGS, areaRunSettings, index })))
        .toEqual([`page:${SHOP_CONTROLLER}`]);
    }
  });

  it("is the Controller a Widget's condition asks, though nothing else on the Page is the Module's", () => {
    // `visibleWhen` on the cart: the Widget's state request names the Controller that answers it.
    const page = tree({
      widgets: [{
        widgetType: BUTTON,
        config: {
          visibleWhen: { source: "controller", key: "cartEmpty", operator: "equals", value: false },
          signalRoutes: {
            emits: [{
              routeKey: "cart-condition",
              capabilityId: "conditionStateRequest",
              scope: "page",
              channel: "condition",
              action: "reload",
              valueType: "none",
              receiver: SHOP_ADDRESS,
            }],
          },
        },
      }],
    });
    expect(types(selectPhiPageAreaControllerSettings({ tree: page, settings: AREA_SETTINGS, areaRunSettings, index })))
      .toEqual([`page:${SHOP_CONTROLLER}`]);
    // The same request in the shell runs it for the whole Area.
    expect(types(selectPhiAreaRunControllerSettings({ tree: page, settings: AREA_SETTINGS, index })))
      .toContain(`area:${SHOP_CONTROLLER}`);
  });

  it("takes the Page's own config for it, once, as the Page's Controller", () => {
    const signalRoutes = { emits: [{ routeKey: "order-open", channel: "orderOpen" }] };
    const page = tree({
      controllerSettings: [{ type: SHOP_CONTROLLER, instanceKey: "default", mountScope: "page", config: { signalRoutes } }],
    });
    const mounted = materializePhiRuntimeControllerSettings({
      tree: page,
      ownerMountScope: "page",
      widgetPluginsByType: new Map(),
      baseSettings: selectPhiPageAreaControllerSettings({ tree: page, settings: AREA_SETTINGS, areaRunSettings, index }),
      enclosingSettings: areaRunSettings,
      activeControllerTypes: [SHOP_CONTROLLER, STATUS_CONTROLLER],
    });
    expect(mounted).toEqual([
      { type: SHOP_CONTROLLER, instanceKey: "default", mountScope: "page", enabled: true, config: { signalRoutes } },
    ]);
  });

  it("is nothing the Area already runs: the Page's config reaches the running one", () => {
    const shell = tree({ widgets: [{ widgetType: BASKET }] });
    const running = selectPhiAreaRunControllerSettings({ tree: shell, settings: AREA_SETTINGS, index });
    expect(selectPhiPageAreaControllerSettings({
      tree: tree({ widgets: [{ widgetType: BASKET }] }),
      settings: AREA_SETTINGS,
      areaRunSettings: running,
      index,
    })).toEqual([]);
  });

  it("is what the Page says it uses beyond its tree -- its Tour, for the Controller that takes one", () => {
    expect(types(selectPhiPageAreaControllerSettings({
      tree: tree(),
      settings: AREA_SETTINGS,
      areaRunSettings,
      index,
      uses: (type) => type === SHOP_CONTROLLER,
    }))).toEqual([`page:${SHOP_CONTROLLER}`]);
    // The Tour Controller can be mounted by the Page that carries a Tour, so a Page without one loads none.
    expect(PHI_TOUR_RUNTIME_CONTROLLER_DEFINITION.allowedMountScopes).toContain("page");
  });
});

/*
 * The landing page draws no shell (`chrome: "none"`), so what a Region uses runs with the shell and not
 * around the landing page (2026-12-07); the Overlays and the Area's own settings render above both.
 */
describe("which `area` Controllers run around the landing page and which with the shell", () => {
  function areaTree(placed: "header" | "overlay"): PhiResolvedCmsRenderableTree {
    return {
      regions: [{ id: 1, regionType: PhiCmsRegionType.HeaderMain, rootLayoutNodeId: "a:header", config: {} } as unknown as PhiCmsRegionNode],
      overlays: [{ id: "a:overlay", bodyLayoutNodeId: "a:overlay-body", config: {} } as unknown as PhiCmsOverlayNode],
      layoutNodes: [
        { id: "a:header", parentLayoutNodeId: null, widgetType: "@phis/ui/modules/core/layouts/stack", config: {} },
        { id: "a:overlay-body", parentLayoutNodeId: null, widgetType: "@phis/ui/modules/core/layouts/stack", config: {} },
      ] as unknown as PhiCmsLayoutNode[],
      contentWidgets: [{
        id: "a:basket",
        parentLayoutNodeId: placed === "header" ? "a:header" : "a:overlay-body",
        widgetType: BASKET,
        config: {},
      }] as unknown as PhiCmsContentWidgetNode[],
      controllerSettings: [],
    };
  }

  it("runs the Shop with the shell where only the Header's cart badge uses it, never around the landing page", () => {
    const { area, shell, all } = selectPhiCmsAreaShellControllerSettings({ tree: areaTree("header"), settings: AREA_SETTINGS, index });
    expect(types(area)).toEqual([`area:${STATUS_CONTROLLER}`]);
    expect(types(shell)).toEqual([`area:${SHOP_CONTROLLER}`]);
    expect(types(all)).toEqual([`area:${SHOP_CONTROLLER}`, `area:${STATUS_CONTROLLER}`]);
    // The landing page that sells something mounts the Shop itself, since nothing around it runs one.
    expect(types(selectPhiPageAreaControllerSettings({
      tree: tree({ widgets: [{ widgetType: BASKET }] }),
      settings: AREA_SETTINGS,
      areaRunSettings: area,
      index,
    }))).toEqual([`page:${SHOP_CONTROLLER}`]);
  });

  it("runs the Shop around every Page, the landing page included, where an Overlay uses it", () => {
    const { area, shell } = selectPhiCmsAreaShellControllerSettings({ tree: areaTree("overlay"), settings: AREA_SETTINGS, index });
    expect(types(area)).toEqual([`area:${SHOP_CONTROLLER}`, `area:${STATUS_CONTROLLER}`]);
    expect(shell).toEqual([]);
  });
});
