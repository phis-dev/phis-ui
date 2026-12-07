import type { PhiCmsInstanceId } from "../../types/cms-instance-id";
import type { PhiResolvedCmsRenderableTree } from "../../types/cms";
import type { PhiRuntimeControllerSetting, PhiRuntimeModuleId } from "../../types/cms-plugins";
import {
  selectPhiAreaRunControllerSettings,
  type PhiRuntimeControllerUseIndex,
} from "../runtime/runtime-controller-materialization";
import { collectPhiRuntimeModuleClientUse } from "../runtime/runtime-module-client-use";
import { treeNamesPhiRuntimeModule } from "../runtime/runtime-module-names";

/*
 * An Area's tree renders in two places, and what it uses loads where each part is drawn.
 *
 * The boundary (`PhiCmsAreaBoundary`) is above both branches of an Area -- its root, the landing page,
 * drawn with `chrome: "none"`, and every other Page, drawn in the shell. It renders the Area's Overlays
 * and holds what the whole Area shares. The shell (`PhiCmsAreaShell`) draws the Area-owned Regions --
 * Header, Footer, Siders -- and only on the `chrome: "shell"` branch. A Module only a Region uses, the
 * Shop for a cart badge in the Header, is therefore the shell's: its Client door opens and its `area`
 * Controller mounts with the shell, and the landing page, which draws no shell, loads neither. Moving from
 * the landing page to a Page mounts the shell anyway, and the door and the Controller with it.
 */

/** The Area tree's two parts: what the boundary renders, and the Regions the shell draws. */
export type PhiCmsAreaShellTreeParts<TTree extends PhiResolvedCmsRenderableTree> = {
  /** Everything but the Regions: the Overlays, the Area's `controllerSettings`, its preset and config. */
  area: TTree;
  /** The Regions and the nodes under them, nothing else. */
  shell: PhiResolvedCmsRenderableTree;
};

const treeParts = new WeakMap<PhiResolvedCmsRenderableTree, PhiCmsAreaShellTreeParts<PhiResolvedCmsRenderableTree>>();

/** Splits an Area tree into what renders on every Page of the Area and what only the shell draws. */
export function splitPhiCmsAreaShellTree<TTree extends PhiResolvedCmsRenderableTree>(
  tree: TTree,
): PhiCmsAreaShellTreeParts<TTree> {
  const known = treeParts.get(tree);
  if (known) return known as PhiCmsAreaShellTreeParts<TTree>;
  const childrenByParent = new Map<PhiCmsInstanceId, PhiCmsInstanceId[]>();
  for (const node of tree.layoutNodes) {
    if (node.parentLayoutNodeId == null) continue;
    const siblings = childrenByParent.get(node.parentLayoutNodeId) ?? [];
    siblings.push(node.id);
    childrenByParent.set(node.parentLayoutNodeId, siblings);
  }
  const shellLayoutIds = new Set<PhiCmsInstanceId>();
  const pending = tree.regions.map((region) => region.rootLayoutNodeId);
  for (let layoutId = pending.pop(); layoutId !== undefined; layoutId = pending.pop()) {
    if (shellLayoutIds.has(layoutId)) continue;
    shellLayoutIds.add(layoutId);
    pending.push(...childrenByParent.get(layoutId) ?? []);
  }
  const inShell = (layoutId: PhiCmsInstanceId) => shellLayoutIds.has(layoutId);
  const parts: PhiCmsAreaShellTreeParts<TTree> = {
    area: {
      ...tree,
      regions: [],
      layoutNodes: tree.layoutNodes.filter((node) => !inShell(node.id)),
      contentWidgets: tree.contentWidgets.filter((widget) => !inShell(widget.parentLayoutNodeId)),
    },
    shell: {
      regions: tree.regions,
      overlays: [],
      layoutNodes: tree.layoutNodes.filter((node) => inShell(node.id)),
      contentWidgets: tree.contentWidgets.filter((widget) => inShell(widget.parentLayoutNodeId)),
      controllerSettings: [],
    },
  };
  treeParts.set(tree, parts);
  return parts;
}

/**
 * The `area` Controllers the Area runs, by where they mount.
 *
 * `area` is what runs on every Page, the landing page included: a Controller that allows only `area`, and
 * one the Overlays or the Area's own `controllerSettings` use. `shell` is what runs because a Region uses
 * it, and only where the shell is drawn. `all` is both, what runs around a Page in the shell
 * (`selectPhiAreaRunControllerSettings` over the whole tree).
 */
export function selectPhiCmsAreaShellControllerSettings({
  tree,
  settings,
  index,
}: {
  tree: PhiResolvedCmsRenderableTree | null;
  settings: readonly PhiRuntimeControllerSetting[];
  index: PhiRuntimeControllerUseIndex;
}) {
  const all = selectPhiAreaRunControllerSettings({ tree, settings, index });
  const area = selectPhiAreaRunControllerSettings({ tree: tree ? splitPhiCmsAreaShellTree(tree).area : null, settings, index });
  const areaSettings = new Set(area);
  return { area, shell: all.filter((setting) => !areaSettings.has(setting)), all };
}

/**
 * The Modules whose Client doors the boundary opens and the ones the shell opens beyond them.
 *
 * The same rule as every scope (`collectPhiRuntimeModuleClientUse`), once per part: the UI providers the
 * Area's nodes need go with the part that names their Module, and the Modules everyone resolves by key
 * (Calendar adapters, media sources) with the boundary.
 */
export function collectPhiCmsAreaClientUse({
  tree,
  moduleSet,
  areaControllerSettings,
  shellControllerSettings,
  uiProviderModuleIds,
}: {
  tree: PhiResolvedCmsRenderableTree | null;
  moduleSet: Parameters<typeof collectPhiRuntimeModuleClientUse>[0]["moduleSet"];
  areaControllerSettings?: readonly Pick<PhiRuntimeControllerSetting, "type">[] | null;
  shellControllerSettings?: readonly Pick<PhiRuntimeControllerSetting, "type">[] | null;
  uiProviderModuleIds?: ReadonlySet<PhiRuntimeModuleId> | null;
}): { area: PhiRuntimeModuleId[]; shell: PhiRuntimeModuleId[] } {
  const parts = tree ? splitPhiCmsAreaShellTree(tree) : null;
  const areaUiProviders = new Set<PhiRuntimeModuleId>();
  const shellUiProviders = new Set<PhiRuntimeModuleId>();
  for (const moduleId of uiProviderModuleIds ?? []) {
    (parts && !treeNamesPhiRuntimeModule(parts.area, moduleId) ? shellUiProviders : areaUiProviders).add(moduleId);
  }
  const area = collectPhiRuntimeModuleClientUse({
    trees: parts ? [parts.area] : [],
    moduleSet,
    controllerSettings: areaControllerSettings,
    uiProviderModuleIds: areaUiProviders,
  });
  const opened = new Set(area);
  const shell = collectPhiRuntimeModuleClientUse({
    trees: parts ? [parts.shell] : [],
    moduleSet,
    controllerSettings: shellControllerSettings,
    uiProviderModuleIds: shellUiProviders,
  }).filter((moduleId) => !opened.has(moduleId));
  return { area, shell };
}
