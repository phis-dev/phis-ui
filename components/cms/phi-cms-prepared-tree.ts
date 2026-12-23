import { cache } from "react";

import { filterPhiCmsRenderableTreeForViewer } from "../../helpers/cms-access-policy";
import type { PhiResolvedRuntimeRenderRegistry } from "../../plugins/runtime-modules/contracts";
import type { PhiBlockRuntime } from "../../types";
import type { PhiResolvedCmsRenderableTree } from "../../types/cms";
import { createPhiSignalAddress, readPhiSignalRouteSet } from "../../types/signals";
import { readPhiVisualAnchorOwner } from "../../types/visual-anchors";

/*
 * Loaded when a render happens, not when this module is imported.
 *
 * The resolver reaches the Site's server credentials and is marked `server-only` for it. Naming it at
 * the top would put that marker in the import graph of everything that so much as reads a helper out of
 * this file -- which is how a pure function being unit-tested ended up asserting that it was a Server
 * Component.
 */
async function resolvePhiCmsTreeFeatures(
  ...args: Parameters<
    typeof import("../../server-helpers/cms-node-features")["resolvePhiCmsTreeFeatures"]
  >
) {
  const { resolvePhiCmsTreeFeatures: resolve } = await import("../../server-helpers/cms-node-features");
  return resolve(...args);
}

/* The fields a `record` condition reads, loaded the same way and for the same reason. */
async function resolvePhiCmsTreeRecordConditionFields(
  ...args: Parameters<
    typeof import("../../server-helpers/cms-node-record")["resolvePhiCmsTreeRecordConditionFields"]
  >
) {
  const { resolvePhiCmsTreeRecordConditionFields: resolve } = await import("../../server-helpers/cms-node-record");
  return resolve(...args);
}

/**
 * The tree with its Widgets' words in the reader's language (`server-helpers/cms-widget-texts.ts`),
 * imported lazily as the passes beside it are.
 */
async function translatePhiCmsTreeWidgetTexts<TTree extends PhiResolvedCmsRenderableTree>(
  tree: TTree,
  registry: PhiResolvedRuntimeRenderRegistry,
  runtime: PhiBlockRuntime,
): Promise<TTree> {
  const { translatePhiCmsTreeWidgetTexts: translate } = await import("../../server-helpers/cms-widget-texts");
  return translate(tree, registry, runtime);
}

/** Lazily imported for the reason above: the pass is `server-only`, the helpers beside it are not. */
async function resolvePhiCmsTreeLinkTargets(
  ...args: Parameters<
    typeof import("../../server-helpers/cms-link-targets")["resolvePhiCmsTreeLinkTargets"]
  >
) {
  const { resolvePhiCmsTreeLinkTargets: resolve } = await import("../../server-helpers/cms-link-targets");
  return resolve(...args);
}

function resolvePhiTreeSignalParticipants(tree: PhiResolvedCmsRenderableTree) {
  const participants = new Set<string>(tree.visualAnchorTargets ?? []);
  // A part is found inside its Widget's frame, so the Widget is drawn live for it too.
  for (const target of tree.visualAnchorTargets ?? []) {
    const owner = readPhiVisualAnchorOwner(target);
    if (owner) participants.add(owner);
  }

  for (const node of [...tree.overlays, ...tree.layoutNodes, ...tree.contentWidgets]) {
    const routes = readPhiSignalRouteSet(node.config.signalRoutes);
    if (!routes) {
      continue;
    }

    participants.add(createPhiSignalAddress("cms", node.id));
    for (const route of [...(routes.emits ?? []), ...(routes.listens ?? [])]) {
      if (typeof route.receiver === "string") {
        participants.add(route.receiver);
      }
    }
  }

  /*
   * What the tree's Controllers are told to send, and to whom. A Widget only a Controller writes to --
   * the warning in a dialog, filled in when the dialog is asked for -- has no route of its own, and
   * without this it was drawn static and never heard what it was sent.
   */
  for (const setting of tree.controllerSettings ?? []) {
    const routes = readPhiSignalRouteSet(setting.config?.signalRoutes);
    for (const route of [...(routes?.emits ?? []), ...(routes?.listens ?? [])]) {
      if (typeof route.receiver === "string") {
        participants.add(route.receiver);
      }
    }
  }

  return participants;
}

async function prepareTree(
  tree: PhiResolvedCmsRenderableTree,
  registry: PhiResolvedRuntimeRenderRegistry,
  runtime: PhiBlockRuntime,
) {
  const viewerTree = filterPhiCmsRenderableTreeForViewer({ tree, viewer: runtime.viewer, registry });
  const [{ features, failures: featureFailures }, recordFields, links, translatedTree] = await Promise.all([
    resolvePhiCmsTreeFeatures(viewerTree, registry, runtime),
    resolvePhiCmsTreeRecordConditionFields(viewerTree, registry, runtime),
    resolvePhiCmsTreeLinkTargets(viewerTree, runtime),
    translatePhiCmsTreeWidgetTexts(viewerTree, registry, runtime),
  ]);
  return {
    tree: translatedTree,
    features,
    featureFailures,
    recordFields,
    links,
    signalParticipants: resolvePhiTreeSignalParticipants(translatedTree),
  };
}

/**
 * A tree as its Regions and Overlays are drawn from it: filtered for the viewer, its features, record fields
 * and link targets resolved, its Widget texts translated. Every Region and the Overlays of one page ask
 * with the same tree, registry and runtime, so the passes run once for all of them. `React.cache` compares
 * the three by identity and keeps the answer for one server render only.
 */
export const preparePhiCmsTree = cache(prepareTree);

export type PhiPreparedCmsTree = Awaited<ReturnType<typeof prepareTree>>;
