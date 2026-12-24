import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./client", () => ({ PhiEditorTextFrame: () => null, PhiEditorInertWidget: () => null }));
vi.mock("../../../factories/widget-renderers", () => ({
  renderPhiWidgetPreviewPlaceholder: (_widget: unknown, title: string) => `placeholder: ${title}`,
}));

import type { PhiResolvedRuntimeRenderRegistry } from "../../contracts";
import { PhiCmsWidgetType } from "../../../../constants/cms-widget-types";
import type { PhiResolvedCmsRenderableTree } from "../../../../types/cms";
import { PhiEditorInertWidget, PhiEditorTextFrame } from "./client";
import { buildPhiEditorCanvasRegistry, listPhiEditorOffCanvasIds } from "./canvas.server";

const tree = {
  regions: [{ regionType: 1, rootLayoutNodeId: "root" }],
  overlays: [],
  layoutNodes: [
    { id: "root", parentLayoutNodeId: null, config: {} },
    { id: "inner", parentLayoutNodeId: "root", config: {} },
    { id: "dialog", parentLayoutNodeId: null, config: {} },
  ],
  contentWidgets: [
    { id: "bound", widgetType: "x/text", parentLayoutNodeId: "inner", config: {} },
    { id: "plain", widgetType: "x/card", parentLayoutNodeId: "root", config: {} },
    { id: "hidden", widgetType: "x/text", parentLayoutNodeId: "dialog", config: {} },
  ],
} as unknown as PhiResolvedCmsRenderableTree;

function registry(): PhiResolvedRuntimeRenderRegistry {
  return {
    widgetRenderPoliciesByType: new Map([
      ["x/card", { runtime: "custom", preview: "custom", authoring: "custom" }],
    ]),
    runtimeWidgetPluginsByType: new Map(),
    previewWidgetPluginsByType: new Map([
      ["x/text", { title: "Text", contentBinding: { storage: "text", sourceField: "text" }, renderPreview: (): string => "live" }],
      ["x/card", { title: "Card", renderPreview: (): string => "card" }],
    ]),
  } as unknown as PhiResolvedRuntimeRenderRegistry;
}

describe("the Pages workspace's canvas", () => {
  it("draws a bound Widget as its field and every other one inert", async () => {
    const canvas = buildPhiEditorCanvasRegistry(tree, registry(), "Not shown");
    const draw = (type: string, id: string): Promise<unknown> => {
      const plugin = canvas.previewWidgetPluginsByType.get(type) as unknown as
        { renderPreview: (args: unknown) => Promise<unknown> };
      return plugin.renderPreview({ widget: { id, config: {} } });
    };
    const field = await draw("x/text", "bound") as { type: unknown; props: { instanceId: string } };
    expect(field.type).toBe(PhiEditorTextFrame);
    expect(field.props.instanceId).toBe("bound");
    const other = await draw("x/card", "plain") as { type: unknown; props: { children: unknown } };
    expect(other.type).toBe(PhiEditorInertWidget);
    expect(other.props.children).toBe("card");
  });

  async function drawn(type: string, plugins: { preview?: unknown; runtime?: unknown }) {
    const single = { ...tree, contentWidgets: [{ id: "one", widgetType: type, config: {} }] } as never;
    const canvas = buildPhiEditorCanvasRegistry(single, {
      widgetRenderPoliciesByType: new Map(),
      runtimeWidgetPluginsByType: new Map(plugins.runtime ? [[type, plugins.runtime]] : []),
      previewWidgetPluginsByType: new Map([[type, plugins.preview]]),
    } as unknown as PhiResolvedRuntimeRenderRegistry, "Not shown");
    const plugin = canvas.previewWidgetPluginsByType.get(type) as unknown as
      { renderPreview: (args: unknown) => Promise<{ props: { children: unknown } }> };
    return (await plugin.renderPreview({ widget: { id: "one", config: {} } })).props.children;
  }

  it("names a Widget whose server component throws only once it is run", async () => {
    async function Navigation(): Promise<string> {
      throw new Error("Missing Phi request navigation context");
    }
    await expect(drawn("x/nav", { preview: { title: "Navigation", renderPreview: () => <Navigation /> } }))
      .resolves.toBe("placeholder: Navigation");
  });

  it("draws Buttons and Cards as they live, and as previewed where the live one is nothing", async () => {
    const preview = { title: "Button", renderPreview: () => "greyed" };
    await expect(drawn(PhiCmsWidgetType.Button, { preview, runtime: { render: () => "live" } })).resolves.toBe("live");
    await expect(drawn(PhiCmsWidgetType.Button, { preview, runtime: { render: () => null } })).resolves.toBe("greyed");
    await expect(drawn("x/other", { preview, runtime: { render: () => "live" } })).resolves.toBe("greyed");
  });

  it("lists the bound Widgets no drawn Region holds", () => {
    expect(listPhiEditorOffCanvasIds(tree, [1], ["bound", "hidden"])).toEqual(["hidden"]);
  });
});
