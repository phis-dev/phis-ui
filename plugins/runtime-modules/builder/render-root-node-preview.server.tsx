import type { CSSProperties, ReactNode } from "react";

import { PhiCmsRegionType } from "../../../constants/phi-cms";
import type { PhiBlockRuntime } from "../../../types";
import type { PhiCmsRuntimeRenderRegistry } from "../../../types/cms-plugins";
import type {
  PhiCmsContentWidgetNode,
  PhiCmsLayoutNode,
  PhiResolvedCmsPageTree,
} from "../../../types/cms";
import type { PhiCmsInstanceId } from "../../../types/cms-instance-id";
import { PhiCmsLayoutRenderer } from "../../../components/cms/phi-cms-layout-renderer";
import { PhiCmsRenderDiagnostic } from "../../../components/cms/phi-cms-render-diagnostic";
import { PhiSlotChildFrame } from "../../../plugins/runtime/phi-slot-child-frame";
import { resolvePhiCmsRegionType } from "../../../helpers/cms-region-keys";
import {
  type PhiBuilderPreviewRegionDraft,
  type PhiBuilderPreviewSnapshot,
} from "./preview-transport";
import { getPhiBuilderRegionDraftKey } from "./region-keys";
import {
  normalizePhiBuilderRootNodeDraft,
  readPhiBuilderRootNodeDraft,
  type PhiBuilderRootNodeDraft,
} from "./root-node-normalization";
import { resolvePhiRenderableBlockGeometry } from "../../../types/renderable-block-geometry";
import { resolvePhiRootScaffoldProperties } from "./builder-geometry";
import {
  phiBlockGeometryQueriesRoom,
  phiSlotContainerAttributes,
} from "../../../helpers/block-geometry-profiles";
import { buildPhiBuilderRootNodeRenderableTree } from "./root-node-renderable-tree";
import { normalizePhiPaddingWidgetConfig } from "../../../types/cms-config";
import { resolvePhiPaddingStyle } from "../../../components/layouts/phi-layout-contract";
import type { PhiBuilderPreviewRuntime } from "./preview-runtime.server";
import type { PhiCmsPageBandFrameShellRegion } from "../../../helpers/region-band-frame";

type PhiBuilderRootNodePreviewInput = PhiBuilderRootNodeDraft;

export type PhiBuilderServerPreviewRegionKey =
  | "header_top"
  | "header_main"
  | "header_bottom"
  | "hero"
  | "sider_left"
  | "sider_right"
  | "content"
  | "footer_top"
  | "footer_main"
  | "footer_bottom";

type PhiBuilderPreviewSnapshotNodes = {
  layoutNodes: readonly PhiCmsLayoutNode[];
  contentWidgets: readonly PhiCmsContentWidgetNode[];
};

/**
 * The runtime a Region preview renders with: one given as it is, or the target Area's runtime the
 * Shells and Pages workspaces prepare for their Preview tab (`preview-runtime.server.ts`), awaited by
 * each Region and drawn as the error in its place where it could not be prepared.
 */
type PhiBuilderPreviewRuntimeSource = PhiBlockRuntime | Promise<PhiBuilderPreviewRuntime>;

type PhiBuilderRootNodeServerPreviewProps = {
  rootNode: PhiBuilderRootNodePreviewInput;
  runtime: PhiBuilderPreviewRuntimeSource;
  regionType?: number;
  regionKey?: string;
  registry: PhiCmsRuntimeRenderRegistry;
  regionConfig?: Record<string, unknown> | null;
  extraPreviewNodes?: PhiBuilderPreviewSnapshotNodes;
  /** The Area Shell's Regions, for the frame it states around a Page band (`PhiCmsLayoutRendererProps.shellRegions`). */
  shellRegions?: readonly PhiCmsPageBandFrameShellRegion[] | null;
};

function buildPreviewTree(
  rootNode: PhiBuilderRootNodePreviewInput,
  regionType: number,
  regionConfig?: Record<string, unknown> | null,
): PhiResolvedCmsPageTree | null {
  return buildPhiBuilderRootNodeRenderableTree({
    rootNode,
    regionType,
    renderMode: "preview",
    regionConfig,
  });
}

export function resolvePhiBuilderPreviewRegionConfig(draft: PhiBuilderPreviewRegionDraft) {
  return {
    ...(draft.regionConfig ?? {}),
    ...(draft.surface == null ? {} : { surface: draft.surface }),
  };
}

function mergePreviewTreeNodes(
  tree: PhiResolvedCmsPageTree,
  extraPreviewNodes?: PhiBuilderRootNodeServerPreviewProps["extraPreviewNodes"],
): PhiResolvedCmsPageTree {
  if (!extraPreviewNodes) {
    return tree;
  }

  const layoutNodesById = new Map<PhiCmsInstanceId, PhiCmsLayoutNode>();
  const contentWidgetsById = new Map<PhiCmsInstanceId, PhiCmsContentWidgetNode>();

  for (const layoutNode of [...extraPreviewNodes.layoutNodes, ...tree.layoutNodes]) {
    layoutNodesById.set(layoutNode.id, layoutNode);
  }
  for (const widget of [...extraPreviewNodes.contentWidgets, ...tree.contentWidgets]) {
    contentWidgetsById.set(widget.id, widget);
  }

  return {
    ...tree,
    layoutNodes: [...layoutNodesById.values()],
    contentWidgets: [...contentWidgetsById.values()],
  };
}

function resolveRootNodeFromPreviewDraft(draft: PhiBuilderPreviewRegionDraft | null | undefined): PhiBuilderRootNodePreviewInput | null {
  return draft?.rootNode ? readPhiBuilderRootNodeDraft(draft.rootNode) : null;
}

/*
 * The nodes of every Region in one preview snapshot, built once per snapshot.
 *
 * Each of the ten Region previews needs all of them -- a signal route may name a node in another Region
 * -- and each used to build every Region's tree again: about a hundred tree builds for one preview
 * request. A snapshot is one parsed object per request and nothing here writes the result, so it is kept
 * by that object and dropped with it.
 */
const previewSnapshotNodes = new WeakMap<PhiBuilderPreviewSnapshot, PhiBuilderPreviewSnapshotNodes>();

function buildPreviewSnapshotNodes(snapshot: PhiBuilderPreviewSnapshot | null): PhiBuilderPreviewSnapshotNodes {
  if (!snapshot) {
    return { layoutNodes: [], contentWidgets: [] };
  }
  let nodes = previewSnapshotNodes.get(snapshot);
  if (!nodes) {
    nodes = collectPreviewSnapshotNodes(snapshot);
    previewSnapshotNodes.set(snapshot, nodes);
  }
  return nodes;
}

function collectPreviewSnapshotNodes(snapshot: PhiBuilderPreviewSnapshot): PhiBuilderPreviewSnapshotNodes {
  const layoutNodes: PhiCmsLayoutNode[] = [];
  const contentWidgets: PhiCmsContentWidgetNode[] = [];

  for (const [draftKey, draft] of Object.entries(snapshot.regionDrafts)) {
    const regionKey = draftKey.split(":").at(-1);
    const rootNode = resolveRootNodeFromPreviewDraft(draft);
    if (!rootNode || !regionKey) {
      continue;
    }

    const tree = buildPreviewTree(
      rootNode,
      resolvePhiCmsRegionType(regionKey),
      resolvePhiBuilderPreviewRegionConfig(draft),
    );
    if (!tree) {
      continue;
    }

    layoutNodes.push(...tree.layoutNodes);
    contentWidgets.push(...tree.contentWidgets);
  }

  return { layoutNodes, contentWidgets };
}

export function buildPhiBuilderPreviewRenderableTrees(
  snapshot: PhiBuilderPreviewSnapshot | null,
): PhiResolvedCmsPageTree[] {
  if (!snapshot) {
    return [];
  }

  const extraPreviewNodes = buildPreviewSnapshotNodes(snapshot);
  return Object.values(snapshot.regionDrafts).flatMap((draft) => {
    const rootNode = resolveRootNodeFromPreviewDraft(draft);
    if (!rootNode) {
      return [];
    }
    const tree = buildPreviewTree(
      rootNode,
      PhiCmsRegionType.Content,
      resolvePhiBuilderPreviewRegionConfig(draft),
    );
    return tree ? [mergePreviewTreeNodes(tree, extraPreviewNodes)] : [];
  });
}

export function PhiBuilderRegionServerPreview({
  snapshot,
  draft,
  regionKey,
  runtime,
  registry,
  shellRegions = null,
}: {
  snapshot: PhiBuilderPreviewSnapshot | null;
  draft?: PhiBuilderPreviewRegionDraft | null;
  regionKey: string;
  runtime: PhiBuilderPreviewRuntimeSource;
  registry: PhiCmsRuntimeRenderRegistry;
  shellRegions?: readonly PhiCmsPageBandFrameShellRegion[] | null;
}) {
  const area = snapshot?.area || "public";
  const pageKey = snapshot?.pageKey ?? null;
  const snapshotDraft = snapshot?.regionDrafts[getPhiBuilderRegionDraftKey(area, regionKey, pageKey)] ?? null;
  const previewDraft = draft ?? snapshotDraft;
  const rootNode = resolveRootNodeFromPreviewDraft(previewDraft);
  const previewRegionConfig = previewDraft
    ? resolvePhiBuilderPreviewRegionConfig(previewDraft)
    : null;
  const extraPreviewNodes = buildPreviewSnapshotNodes(snapshot);

  if (!rootNode) {
    return null;
  }

  return (
    <PhiBuilderRootNodeServerPreview
      rootNode={rootNode}
      runtime={runtime}
      regionKey={regionKey}
      regionType={resolvePhiCmsRegionType(regionKey)}
      registry={registry}
      regionConfig={previewRegionConfig}
      extraPreviewNodes={extraPreviewNodes}
      shellRegions={shellRegions}
    />
  );
}

/**
 * The Preview tab's Regions, rendered as the target Area's visitors see them.
 *
 * `prepareRuntime` is started here and only here, once, when there is a snapshot to preview -- an Editor
 * view prepares nothing -- and every Region renders with what it settles to: the target Area's runtime,
 * whose navigation context it set up in this request, or the error, drawn in each Region's place.
 */
export function buildPhiBuilderServerPreviewRegions({
  snapshot,
  prepareRuntime,
  registry,
  shellRegions = null,
}: {
  snapshot: PhiBuilderPreviewSnapshot | null;
  prepareRuntime: () => Promise<PhiBuilderPreviewRuntime>;
  registry: PhiCmsRuntimeRenderRegistry;
  /**
   * The target Area Shell's Regions as the Builder reads them, where the previewed Regions are a Page's:
   * its bands are drawn in the frame the Shell states (SHELL.md "The Shell's frame for a Page band").
   */
  shellRegions?: readonly PhiCmsPageBandFrameShellRegion[] | null;
}): Partial<Record<PhiBuilderServerPreviewRegionKey, ReactNode>> {
  if (!snapshot) {
    return {};
  }
  const runtime = prepareRuntime();

  const regionKeys: PhiBuilderServerPreviewRegionKey[] = [
    "header_top",
    "header_main",
    "header_bottom",
    "hero",
    "sider_left",
    "sider_right",
    "content",
    "footer_top",
    "footer_main",
    "footer_bottom",
  ];

  return Object.fromEntries(
    regionKeys.map((regionKey) => [
      regionKey,
      <PhiBuilderRegionServerPreview
        key={regionKey}
        snapshot={snapshot}
        regionKey={regionKey}
        runtime={runtime}
        registry={registry}
        shellRegions={shellRegions}
      />,
    ]),
  );
}

async function PhiBuilderRootNodeServerPreview({
  rootNode,
  runtime,
  regionType = PhiCmsRegionType.Content,
  registry,
  regionConfig = null,
  extraPreviewNodes,
  shellRegions = null,
}: PhiBuilderRootNodeServerPreviewProps): Promise<ReactNode> {
  const rootSlotChildKind = rootNode.kind === "widget" ? "widget" : "layout";
  const prepared = "then" in runtime ? await runtime : { runtime, error: null };
  if (prepared.error) {
    return (
      <PhiCmsRenderDiagnostic
        issue={{
          code: "render-failed",
          kind: rootSlotChildKind,
          type: rootNode.typeKey,
          blockId: rootNode.id ?? null,
          detail: prepared.error.message,
        }}
      />
    );
  }
  const rootGeometry = resolvePhiRenderableBlockGeometry(normalizePhiBuilderRootNodeDraft(rootNode).rootNodeGeometry);
  const tree = buildPreviewTree(rootNode, regionType, regionConfig);

  if (!tree) {
    return null;
  }

  const previewTree = mergePreviewTreeNodes(tree, extraPreviewNodes);
  const regionPaddingStyle = resolvePhiPaddingStyle(
    normalizePhiPaddingWidgetConfig(regionConfig) ?? {},
  );

  return (
    <div
      data-phi-builder-server-preview-region={
        regionType === PhiCmsRegionType.SiderLeft
          ? "sider_left"
          : regionType === PhiCmsRegionType.SiderRight
            ? "sider_right"
            : undefined
      }
      className="phi-cms-region-shell phi-cms-region-shell--fill"
      style={{
        width: "100%",
        height: "100%",
      }}
    >
      <div
        className="phi-cms-region-shell__content"
        {...phiSlotContainerAttributes(phiBlockGeometryQueriesRoom(rootGeometry))}
        style={regionPaddingStyle}
      >
        <PhiSlotChildFrame
          className="phi-builder-root-scaffold__slot"
          kind={rootSlotChildKind}
          blockId={rootNode.id ?? null}
          explicitInlineSize={rootGeometry.explicitInline}
          explicitBlockSize={rootGeometry.explicitBlock}
          style={
            resolvePhiRootScaffoldProperties(rootGeometry) as CSSProperties & Record<`--${string}`, string>
          }
        >
        <PhiCmsLayoutRenderer
          tree={{
            ...previewTree,
            regions: previewTree.regions.map((region) => ({
              ...region,
              regionType,
            })),
          }}
          runtime={prepared.runtime}
          regionTypes={[regionType]}
          stackGap={0}
          registry={registry}
          shellRegions={shellRegions}
        />
        </PhiSlotChildFrame>
      </div>
    </div>
  );
}
