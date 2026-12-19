import { isPhiRecord } from "../../../helpers/is-record";
import { stripPhiResolvedAssetProjections } from "../../../components/media/image-presentation";
import type {
  PhiCmsContentWidgetNode,
  PhiCmsLayoutNode,
  PhiCmsLayoutRenderNode,
  PhiResolvedCmsPageTree,
} from "../../../types/cms";
import { comparePhiCmsInstanceIds, type PhiCmsInstanceId } from "../../../types/cms-instance-id";
import { resolvePhiCmsRegionKey } from "../../../helpers/cms-region-keys";
import {
  type PhiDeveloperBuilderArea,
  type PhiDeveloperBuilderRegionDraft,
} from "./developer-workspace-types";
import type {
  PhiRenderableBlockResponsiveSize,
} from "../../../types/renderable-block";
import { readPhiLengthValue, type PhiCssLength } from "../../../types/length";
import { getPhiBuilderDefaultRegionDraft } from "./region-defaults";
import {
  getPhiBuilderRegionDraftKey,
  PHI_BUILDER_PAGE_REGION_KEYS,
  PHI_BUILDER_SHELL_REGION_KEYS,
  type PhiBuilderRegionKey,
} from "./region-keys";
import { readPhiSurface } from "../../../types/surface";
import { normalizePhiRenderableBlockSize } from "../../../helpers/renderable-block-normalizers";
import { hasPhiFlag, readPhiFlags } from "../../../helpers/flags";
import { PhiCmsFlags } from "../../../constants/phi-cms";
import { normalizePhiViewportFlags } from "../../../types/access";

type JsonRecord = Record<string, unknown>;

type BuilderPersistedRegionConfig = {
  /** The Region's behaviour bits (`PhiCmsFlags`); `Sticky` is the draft's own `sticky` on its way out. */
  flags?: number;
  offsetTop?: PhiCssLength;
  size?: PhiRenderableBlockResponsiveSize;
  minSize?: PhiRenderableBlockResponsiveSize;
  maxSize?: PhiRenderableBlockResponsiveSize;
  /*
   * Not an offer, an inventory. Geometry is stated in the three above; these are what older stored
   * configs still carry, and they are declared here so that the sweep further down -- which deletes
   * every one of them on each save -- can name them. They go when no stored config has them left.
   */
  width?: number | string;
  height?: number | string;
  minWidth?: number | string;
  maxWidth?: number | string;
  minHeight?: number | string;
  maxHeight?: number | string;
  zIndex?: number;
  /** The widths the Region shows on (`PhiViewport` bits); none stored is every width. */
  viewportFlags?: number;
  surface?: unknown;
  padding?: number | string;
  paddingTop?: number | string;
  paddingRight?: number | string;
  paddingBottom?: number | string;
  paddingLeft?: number | string;
  /** A Page band's frame, the Shell's and the Page's (SHELL.md "The Shell's frame for a Page band"). */
  pageBandFrame?: unknown;
  bandFrame?: unknown;
};

const BUILDER_REGION_KEYS = [...PHI_BUILDER_SHELL_REGION_KEYS, ...PHI_BUILDER_PAGE_REGION_KEYS] as const;
type PhiBuilderHydrationTree = Pick<PhiResolvedCmsPageTree, "regions" | "layoutNodes" | "contentWidgets">;

function toJsonRecord(value: unknown) {
  return isPhiRecord(value)
    ? (value as JsonRecord)
    : {};
}

function isPhiBuilderRegionKey(value: string): value is PhiBuilderRegionKey {
  return BUILDER_REGION_KEYS.includes(value as PhiBuilderRegionKey);
}

function buildLayoutRenderTree(tree: PhiBuilderHydrationTree, rootLayoutNodeId: PhiCmsInstanceId) {
  const layoutById = new Map<PhiCmsInstanceId, PhiCmsLayoutNode>(tree.layoutNodes.map((node) => [node.id, node]));
  const childLayoutsByParent = new Map<PhiCmsInstanceId, PhiCmsLayoutNode[]>();
  const childWidgetsByParent = new Map<PhiCmsInstanceId, PhiCmsContentWidgetNode[]>();

  for (const layoutNode of tree.layoutNodes) {
    if (layoutNode.parentLayoutNodeId == null) {
      continue;
    }
    const current = childLayoutsByParent.get(layoutNode.parentLayoutNodeId) ?? [];
    current.push(layoutNode);
    childLayoutsByParent.set(layoutNode.parentLayoutNodeId, current);
  }

  for (const widget of tree.contentWidgets) {
    const current = childWidgetsByParent.get(widget.parentLayoutNodeId) ?? [];
    current.push(widget);
    childWidgetsByParent.set(widget.parentLayoutNodeId, current);
  }

  function createNode(layoutNodeId: PhiCmsInstanceId): PhiCmsLayoutRenderNode | null {
    const node = layoutById.get(layoutNodeId);
    if (!node) {
      return null;
    }

    const childLayouts = (childLayoutsByParent.get(layoutNodeId) ?? [])
      .slice()
      .sort((left, right) => left.sortOrder - right.sortOrder || comparePhiCmsInstanceIds(left.id, right.id))
      .map((child) => createNode(child.id))
      .filter((child): child is PhiCmsLayoutRenderNode => child !== null);
    const childWidgets = (childWidgetsByParent.get(layoutNodeId) ?? [])
      .slice()
      .sort((left, right) => left.sortOrder - right.sortOrder || comparePhiCmsInstanceIds(left.id, right.id));

    return {
      ...node,
      childLayouts,
      childWidgets,
    };
  }

  return createNode(rootLayoutNodeId);
}

function normalizeHydratedChildLayouts(nodes: PhiCmsLayoutRenderNode[]): PhiCmsLayoutRenderNode[] {
  return nodes.map((node) => ({
    ...node,
    childLayouts: normalizeHydratedChildLayouts(node.childLayouts ?? []),
    childWidgets: normalizeHydratedChildWidgets(node.childWidgets ?? []),
  }));
}

function normalizeHydratedChildWidgets(widgets: PhiCmsContentWidgetNode[]): PhiCmsContentWidgetNode[] {
  return widgets.map((widget) => ({ ...widget }));
}

function buildRegionDraft(
  regionKey: string,
  regionConfig: BuilderPersistedRegionConfig,
  rootNode: PhiCmsLayoutRenderNode | null,
): PhiDeveloperBuilderRegionDraft {
  const fallback = getPhiBuilderDefaultRegionDraft(regionKey);

  return {
    ...fallback,
    regionConfig: toJsonRecord(regionConfig),
    sticky: hasPhiFlag(readPhiFlags(regionConfig.flags), PhiCmsFlags.Sticky),
    offsetTop: readPhiLengthValue(regionConfig.offsetTop) ?? fallback.offsetTop,
    size: normalizePhiRenderableBlockSize(regionConfig.size) ?? fallback.size,
    minSize: normalizePhiRenderableBlockSize(regionConfig.minSize) ?? fallback.minSize,
    maxSize: normalizePhiRenderableBlockSize(regionConfig.maxSize) ?? fallback.maxSize,
    zIndex: typeof regionConfig.zIndex === "number" && Number.isInteger(regionConfig.zIndex)
      ? regionConfig.zIndex
      : fallback.zIndex,
    // On which widths the Region shows; the Inspector's Viewport section edits it, so it reads back here.
    viewportFlags: normalizePhiViewportFlags(regionConfig.viewportFlags),
    surface: readPhiSurface(regionConfig.surface),
    // The root Layout as the node it is in the tree; its config is the one copy of what it says.
    rootNode: rootNode
      ? {
        ...rootNode,
        childLayouts: normalizeHydratedChildLayouts(rootNode.childLayouts ?? []),
        childWidgets: normalizeHydratedChildWidgets(rootNode.childWidgets ?? []),
      }
      : null,
  };
}

export function buildPhiDeveloperBuilderRegionDraftsFromTree(
  tree: PhiBuilderHydrationTree,
  area: PhiDeveloperBuilderArea,
  /** Null for the Area shell, whose regions are Area-scoped and name no Page. */
  pageKey: string | null,
  regionKeys: readonly PhiBuilderRegionKey[] = BUILDER_REGION_KEYS,
) {
  const drafts: Record<string, PhiDeveloperBuilderRegionDraft> = {};
  const regionEntries: Array<readonly [PhiBuilderRegionKey, (typeof tree.regions)[number]]> = [];

  for (const region of tree.regions) {
    const key = resolvePhiCmsRegionKey(region.regionType);
    if (key && isPhiBuilderRegionKey(key)) {
      regionEntries.push([key, region] as const);
    }
  }

  const regionByKey = new Map<PhiBuilderRegionKey, (typeof tree.regions)[number]>(regionEntries);

  for (const regionKey of regionKeys) {
    const region = regionByKey.get(regionKey) ?? null;
    const rootNode = region ? buildLayoutRenderTree(tree, region.rootLayoutNodeId) : null;
    drafts[getPhiBuilderRegionDraftKey(area, regionKey, pageKey)] = buildRegionDraft(
      regionKey,
      toJsonRecord(region?.config) as BuilderPersistedRegionConfig,
      rootNode,
    );
  }

  return drafts;
}

export function serializePhiDeveloperBuilderRegionConfig(
  _regionKey: string,
  draft: PhiDeveloperBuilderRegionDraft,
) {
  const base = {
    ...toJsonRecord(draft.regionConfig),
  } as BuilderPersistedRegionConfig;

  base.flags = draft.sticky
    ? readPhiFlags(base.flags) | PhiCmsFlags.Sticky
    : readPhiFlags(base.flags) & ~PhiCmsFlags.Sticky;
  base.offsetTop = draft.offsetTop ?? 0;

  if (draft.size?.width != null || draft.size?.height != null) {
    base.size = {
      ...(draft.size?.width == null ? {} : { width: draft.size.width }),
      ...(draft.size?.height == null ? {} : { height: draft.size.height }),
    };
  } else {
    delete base.size;
  }

  if (draft.maxSize?.width != null || draft.maxSize?.height != null) {
    base.maxSize = {
      ...(draft.maxSize?.width == null ? {} : { width: draft.maxSize.width }),
      ...(draft.maxSize?.height == null ? {} : { height: draft.maxSize.height }),
    };
  } else {
    delete base.maxSize;
  }

  if (draft.minSize?.width != null || draft.minSize?.height != null) {
    base.minSize = {
      ...(draft.minSize?.width == null ? {} : { width: draft.minSize.width }),
      ...(draft.minSize?.height == null ? {} : { height: draft.minSize.height }),
    };
  } else {
    delete base.minSize;
  }

  delete base.width;
  delete base.height;
  delete base.minWidth;
  delete base.maxWidth;
  delete base.minHeight;
  delete base.maxHeight;

  if (draft.zIndex != null) {
    base.zIndex = draft.zIndex;
  } else {
    delete base.zIndex;
  }

  /*
   * Every width is the default and is stored as nothing. The Inspector edited this on the draft and the
   * save never wrote it, so a Region set to wide screens only came back on every width after a reload.
   */
  const viewportFlags = normalizePhiViewportFlags(draft.viewportFlags);
  if (viewportFlags !== 0) {
    base.viewportFlags = viewportFlags;
  } else {
    delete base.viewportFlags;
  }

  // The draft Background carries the Picker's delivery projection so the Editor can draw the current
  // crop; stored content must not, or a focal change would leave a stale revision behind.
  const surface = readPhiSurface(draft.surface);
  if (surface != null) {
    base.surface = stripPhiResolvedAssetProjections(surface);
  } else {
    delete base.surface;
  }
  // The same for a band frame's Surface (SHELL.md "The Shell's frame for a Page band"), on either side.
  for (const key of ["pageBandFrame", "bandFrame"] as const) {
    if (base[key] != null && typeof base[key] === "object") {
      base[key] = stripPhiResolvedAssetProjections(base[key]);
    }
  }

  return base;
}
