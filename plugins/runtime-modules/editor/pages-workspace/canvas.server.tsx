import "server-only";

import { isValidElement, type ReactNode } from "react";

import { PhiCmsWidgetType } from "../../../../constants/cms-widget-types";
import { PHI_CMS_REGION_TYPE_BY_KEY } from "../../../../helpers/cms-region-keys";
import type { PhiResolvedCmsRenderableTree } from "../../../../types/cms";
import type {
  PhiCmsPreviewWidgetPlugin,
  PhiCmsWidgetPluginRenderArgs,
  PhiRuntimeModuleRenderPolicies,
} from "../../../../types/cms-plugins";
import { resolvePhiCmsStoredWidgetContentBinding } from "../../../../helpers/cms-content-binding";
import { renderPhiWidgetPreviewPlaceholder } from "../../../factories/widget-renderers";
import type { PhiResolvedRuntimeRenderRegistry } from "../../contracts";
import { PhiEditorInertWidget, PhiEditorTextFrame } from "./client";

/*
 * The Page in its own layout, drawn as the Builder's Preview draws it -- except that a Widget with
 * content of its own is the field for that content, and every other Widget is inert.
 */

const PHI_EDITOR_WIDGET_POLICIES: PhiRuntimeModuleRenderPolicies = {
  runtime: "custom",
  preview: "custom",
  authoring: "custom",
};

/*
 * A Button without a target of its own to press is drawn greyed by the Preview. Both are drawn as they
 * live instead -- inert like every other Widget here, and doing nothing but looking as the Page does.
 */
const PHI_EDITOR_DRAWN_AS_LIVE: ReadonlySet<string> = new Set([PhiCmsWidgetType.Button, PhiCmsWidgetType.Card]);

/**
 * A Widget's render hands back an async server component more often than it throws itself, and such a
 * component runs only after the `try` around the render has been left: it took the Page down, and no
 * boundary catches an error on the server. So it is run here, where it can be caught.
 */
async function settlePhiEditorDrawing(node: ReactNode): Promise<ReactNode> {
  let settled = node;
  while (
    isValidElement(settled) &&
    typeof settled.type === "function" &&
    settled.type.constructor.name === "AsyncFunction"
  ) {
    settled = await (settled.type as (props: unknown) => Promise<ReactNode>)(settled.props);
  }
  return settled;
}

export function toPhiEditorCanvasTree(tree: PhiResolvedCmsRenderableTree): PhiResolvedCmsRenderableTree {
  const preview = <TNode extends { config: Record<string, unknown> }>(node: TNode): TNode =>
    ({ ...node, config: { ...node.config, renderMode: "preview" } });
  return {
    ...tree,
    layoutNodes: tree.layoutNodes.map(preview),
    contentWidgets: tree.contentWidgets.map(preview),
  };
}

/**
 * What the registry is resolved for beside the canvas itself: the Widgets drawn as they live, asked for
 * live, or their live renderer would not be loaded.
 */
export function toPhiEditorLiveDemandTree(tree: PhiResolvedCmsRenderableTree): PhiResolvedCmsRenderableTree {
  return {
    ...tree,
    layoutNodes: [],
    overlays: [],
    regions: [],
    contentWidgets: tree.contentWidgets
      .filter((widget) => PHI_EDITOR_DRAWN_AS_LIVE.has(widget.widgetType))
      .map((widget) => ({ ...widget, config: { ...widget.config, renderMode: "live" } })),
  };
}

export function buildPhiEditorCanvasRegistry(
  tree: PhiResolvedCmsRenderableTree,
  registry: PhiResolvedRuntimeRenderRegistry,
  placeholder: string,
): PhiResolvedRuntimeRenderRegistry {
  const policies = new Map(registry.widgetRenderPoliciesByType);
  const previews = new Map(registry.previewWidgetPluginsByType);

  for (const type of new Set(tree.contentWidgets.map((widget) => widget.widgetType))) {
    const runtimePlugin = registry.runtimeWidgetPluginsByType.get(type) ?? null;
    const previewPlugin = registry.previewWidgetPluginsByType.get(type) ?? null;
    const plugin = previewPlugin ?? runtimePlugin;
    const declared = registry.widgetRenderPoliciesByType.get(type)?.preview ?? null;
    const draw = declared === "runtimeReadOnly" ? runtimePlugin?.render : previewPlugin?.renderPreview;
    const live = PHI_EDITOR_DRAWN_AS_LIVE.has(type) ? runtimePlugin?.render : undefined;

    const render = async (args: PhiCmsWidgetPluginRenderArgs<unknown>): Promise<ReactNode> => {
      const { widget } = args;
      if (resolvePhiCmsStoredWidgetContentBinding(plugin?.contentBinding, widget)) {
        return <PhiEditorTextFrame instanceId={widget.id} />;
      }
      /*
       * A Widget this Area does not carry, or that cannot be drawn away from its own Area (its Module's
       * navigation, a record the Page is about), is named in its place rather than taking the Page down.
       */
      const quiet = () => renderPhiWidgetPreviewPlaceholder(widget, plugin?.title ?? placeholder);
      let drawn: ReactNode;
      try {
        if (declared === "visualPlaceholder" || !draw) {
          drawn = quiet();
        } else {
          // A Button bound to a record field is nothing on a Page without its record; the Preview still shows it.
          drawn = live ? await settlePhiEditorDrawing(await live(args)) : null;
          drawn ??= await settlePhiEditorDrawing(await draw(args));
        }
      } catch {
        drawn = quiet();
      }
      return drawn == null || drawn === false
        ? drawn
        : <PhiEditorInertWidget fallback={quiet()}>{drawn}</PhiEditorInertWidget>;
    };

    policies.set(type, PHI_EDITOR_WIDGET_POLICIES);
    previews.set(type, {
      ...(plugin ?? {
        kind: "widget",
        pluginKey: type,
        typeKey: type,
        title: placeholder,
        fields: [],
        parseConfig: (raw: Record<string, unknown>) => raw,
      }),
      renderPreview: render,
    } as PhiCmsPreviewWidgetPlugin<unknown>);
  }

  return { ...registry, widgetRenderPoliciesByType: policies, previewWidgetPluginsByType: previews };
}

/** The Regions an Area's header and footer stand in. */
export const PHI_EDITOR_SHELL_REGION_TYPES: readonly number[] = [
  PHI_CMS_REGION_TYPE_BY_KEY.header_top,
  PHI_CMS_REGION_TYPE_BY_KEY.header_main,
  PHI_CMS_REGION_TYPE_BY_KEY.header_bottom,
  PHI_CMS_REGION_TYPE_BY_KEY.footer_top,
  PHI_CMS_REGION_TYPE_BY_KEY.footer_main,
  PHI_CMS_REGION_TYPE_BY_KEY.footer_bottom,
];

/**
 * The bound Widgets the drawn Regions do not hold: in a dialog, a drawer, or a Region left out. They are
 * listed under the canvas, so no text of the Page is out of reach.
 */
export function listPhiEditorOffCanvasIds(
  tree: PhiResolvedCmsRenderableTree,
  regionTypes: readonly number[],
  instanceIds: readonly string[],
): string[] {
  const roots = new Set<string>(tree.regions
    .filter((region) => regionTypes.includes(region.regionType))
    .flatMap((region) => region.rootLayoutNodeId ?? []));
  const parents = new Map<string, string | null>(
    tree.layoutNodes.map((node) => [node.id, node.parentLayoutNodeId ?? null]),
  );
  const widgets = new Map(tree.contentWidgets.map((widget) => [widget.id as string, widget]));
  return instanceIds.filter((instanceId) => {
    let layoutId: string | null = widgets.get(instanceId)?.parentLayoutNodeId ?? null;
    for (let depth = 0; layoutId != null && depth <= parents.size; depth += 1) {
      if (roots.has(layoutId)) return false;
      layoutId = parents.get(layoutId) ?? null;
    }
    return true;
  });
}
