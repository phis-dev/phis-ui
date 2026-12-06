// @vitest-environment happy-dom
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import type { PhiCmsContentWidgetNode, PhiResolvedCmsRenderableTree } from "../../types/cms";
import type { PhiRuntimeModuleId } from "../../types/cms-plugins";
import {
  PhiRuntimeModuleClientDoors,
  PhiSiteModuleClientDoorsProvider,
  type PhiSiteModuleClientDoor,
} from "../../components/runtime/runtime-module-client-doors";
import { collectPhiRuntimeModuleClientUse } from "../../components/runtime/runtime-module-client-use";
import {
  PhiRuntimeModuleRenderClientManifestProvider,
  usePhiRuntimeModuleRenderClient,
} from "../../components/runtime/runtime-module-render-client-manifest";
import { collectPhiSiteModuleClientContributions } from "../../module-projection-client";
import { openPhiSiteModuleClientDoor } from "./site-module-client-doors";

/*
 * A package's Client code loads where a Page uses one of its Modules (2026-12-06): the server says which
 * Modules a rendered scope uses, and the Area's boundary opens only those packages' doors.
 */

const SHOP = "@acme/shop/modules/shop" as PhiRuntimeModuleId;
const SUPPORT = "@acme/support/modules/support" as PhiRuntimeModuleId;
const CORE = "@phis/ui/modules/core" as PhiRuntimeModuleId;
const BASKET = "@acme/shop/modules/shop/widgets/basket";
const TICKETS = "@acme/support/modules/support/widgets/tickets";
const BUTTON = "@phis/ui/modules/core/widgets/button";

function tree(widgets: readonly { widgetType: string; config?: Record<string, unknown> }[]): PhiResolvedCmsRenderableTree {
  return {
    regions: [],
    overlays: [],
    layoutNodes: [],
    contentWidgets: widgets.map((widget, index) => ({
      id: `a:widget-${index}`,
      parentLayoutNodeId: "a:layout",
      config: {},
      ...widget,
    }) as unknown as PhiCmsContentWidgetNode),
    controllerSettings: [],
  };
}

const moduleSet = {
  activeModuleIds: new Set([CORE, SHOP, SUPPORT]),
  ownerModuleIdByControllerType: new Map([["@acme/shop/modules/shop/controller/default", SHOP]]),
  calendarAdapterDescriptorsByKey: new Map(),
  mediaSourceDescriptorsByKey: new Map(),
} as unknown as Parameters<typeof collectPhiRuntimeModuleClientUse>[0]["moduleSet"];

describe("which Modules a rendered scope uses", () => {
  it("is none of the installed ones on a landing page that holds none of them", () => {
    expect(collectPhiRuntimeModuleClientUse({ trees: [tree([{ widgetType: BUTTON, config: { label: "Start" } }])], moduleSet }))
      .toEqual([CORE]);
  });

  it("is the Shop where a Shop Widget stands, a route or condition names its Controller, or the scope mounts it", () => {
    for (const trees of [
      [tree([{ widgetType: BASKET }])],
      [tree([{ widgetType: BUTTON, config: { signalRoutes: { emits: [{ receiver: "controller:@acme/shop/modules/shop/controller/default:default" }] } } }])],
      [tree([{ widgetType: BUTTON, config: { binding: { provider: "@acme/shop/modules/shop/records/product" } } }])],
    ]) {
      expect(collectPhiRuntimeModuleClientUse({ trees, moduleSet })).toContain(SHOP);
    }
    expect(collectPhiRuntimeModuleClientUse({
      trees: [tree([])],
      moduleSet,
      controllerSettings: [{ type: "@acme/shop/modules/shop/controller/default" }],
    })).toContain(SHOP);
  });

  it("is not a Module whose id only prefixes another's", () => {
    expect(collectPhiRuntimeModuleClientUse({ trees: [tree([{ widgetType: "@acme/shop/modules/shop-extra/widgets/x" }])], moduleSet }))
      .not.toContain(SHOP);
  });
});

describe("which doors a rendered scope opens", () => {
  const opened: string[] = [];
  function door(moduleId: PhiRuntimeModuleId, widgetType: string): PhiSiteModuleClientDoor {
    const Opened = openPhiSiteModuleClientDoor({
      phiModuleClientContributions: { modules: [{ moduleId, renderClients: [[widgetType, () => null]] }] },
    });
    return {
      moduleIds: [moduleId],
      Door: (props) => {
        opened.push(moduleId);
        return <Opened {...props} />;
      },
    };
  }
  const { doors } = collectPhiSiteModuleClientContributions({ doors: [door(SHOP, BASKET), door(SUPPORT, TICKETS)] });

  function Probe({ type }: { type: string }) {
    return <span data-type={type}>{usePhiRuntimeModuleRenderClient(type) ? "drawn" : "absent"}</span>;
  }
  function Area({ children }: { children: ReactNode }) {
    return (
      <PhiRuntimeModuleRenderClientManifestProvider manifest={new Map()}>
        <PhiSiteModuleClientDoorsProvider doors={doors}>{children}</PhiSiteModuleClientDoorsProvider>
      </PhiRuntimeModuleRenderClientManifestProvider>
    );
  }
  const page = (moduleIds: readonly string[]) => (
    <Area>
      <PhiRuntimeModuleClientDoors moduleIds={moduleIds}>
        <Probe type={BASKET} />
        <Probe type={TICKETS} />
      </PhiRuntimeModuleClientDoors>
    </Area>
  );

  it("is none on the landing page", () => {
    opened.length = 0;
    const view = render(page([CORE]));
    expect(opened).toEqual([]);
    expect(view.container.textContent).toBe("absentabsent");
    view.unmount();
  });

  it("is the Shop's on a Page with a Shop Widget, and no other package's", () => {
    opened.length = 0;
    const view = render(page([CORE, SHOP]));
    expect(new Set(opened)).toEqual(new Set([SHOP]));
    expect(view.container.querySelector(`[data-type="${BASKET}"]`)?.textContent).toBe("drawn");
    expect(view.container.querySelector(`[data-type="${TICKETS}"]`)?.textContent).toBe("absent");
    view.unmount();
  });

  it("opens the Shop's on a client navigation from the landing page to a Shop Page", () => {
    opened.length = 0;
    const view = render(page([CORE]));
    expect(opened).toEqual([]);
    view.rerender(page([CORE, SHOP]));
    expect(new Set(opened)).toEqual(new Set([SHOP]));
    expect(view.container.querySelector(`[data-type="${BASKET}"]`)?.textContent).toBe("drawn");
    view.unmount();
  });

  it("does not open a door twice where the shell opened it already", () => {
    opened.length = 0;
    const view = render(
      <Area>
        <PhiRuntimeModuleClientDoors moduleIds={[SHOP]}>
          <PhiRuntimeModuleClientDoors moduleIds={[SHOP]}>
            <Probe type={BASKET} />
          </PhiRuntimeModuleClientDoors>
        </PhiRuntimeModuleClientDoors>
      </Area>,
    );
    expect(view.container.textContent).toBe("drawn");
    expect(new Set(opened)).toEqual(new Set([SHOP]));
    view.unmount();
  });
});
