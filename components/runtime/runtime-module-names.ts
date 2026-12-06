import type { PhiResolvedCmsRenderableTree } from "../../types/cms";

/** A tree as one text -- its nodes, configs, routes, Overlays, Controller settings: read once per tree. */
const treeTexts = new WeakMap<PhiResolvedCmsRenderableTree, string>();

function readTreeText(tree: PhiResolvedCmsRenderableTree) {
  let text = treeTexts.get(tree);
  if (text === undefined) {
    text = JSON.stringify(tree);
    treeTexts.set(tree, text);
  }
  return text;
}

/**
 * Whether a tree names a Module: anything it holds under the Module's namespace.
 *
 * Every identifier a Module owns is built under its id (MODULES.md, "Identity and ownership rules"): its
 * Widget and Layout types, its Controller's type and address, its Data and record Providers, its Forms,
 * Calendar adapters, item renderers and signal schemas. So a tree that holds a Widget of the Module, routes
 * to its Controller, asks its Controller a condition, binds one of its Providers or places one of its
 * Forms names it, and one that does none of these does not -- the one rule for Controllers and Client
 * doors alike, whatever Preset or Overlay the node came from.
 */
export function treeNamesPhiRuntimeModule(tree: PhiResolvedCmsRenderableTree, moduleId: string) {
  return textNamesPhiRuntimeModule(readTreeText(tree), moduleId);
}

/** The same rule over any text: a Form's descriptor, a resolved config. */
export function textNamesPhiRuntimeModule(text: string, moduleId: string) {
  return text.includes(`${moduleId}/`) || text.includes(`"${moduleId}"`);
}

/** Whether a tree holds a text anywhere: a Controller's address, as a route or a condition writes it. */
export function treeHoldsPhiText(tree: PhiResolvedCmsRenderableTree, fragment: string) {
  return readTreeText(tree).includes(fragment);
}
