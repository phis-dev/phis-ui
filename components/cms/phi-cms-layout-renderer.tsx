import { checkDialogHeaderTabs } from "../../helpers/dialog-header-tabs";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { resolvePhiRenderFailureCode } from "../widgets/config/strict-config-reader";

import { readPhiCmsRegionPageScope, resolvePhiCmsRegionPageScope } from "../../helpers/region-page-scope";
import { isPhiCmsWidgetContentUnpublished } from "../../helpers/cms-content-binding";
import type {
  PhiCmsContentWidgetNode,
  PhiCmsLayoutRenderNode,
  PhiCmsOverlayNode,
  PhiResolvedCmsRenderableTree,
} from "../../types/cms";
import { comparePhiCmsInstanceIds, type PhiCmsInstanceId } from "../../types/cms-instance-id";
import { readPhiVisualAnchorOwner } from "../../types/visual-anchors";
import type { PhiBlockRuntime, PhiSignalScope } from "../../types";
import { hasPhiFlag } from "../../helpers/flags";
import { PhiCmsFlags } from "../../constants/phi-cms";
import type { PhiRenderableBlock, PhiRenderableBlockBase, PhiRenderableBlockRuntime } from "../../types/renderable-block";
import type { PhiSurfacePolicy } from "../../types/surface";
import type {
  PhiCmsLayoutPlugin,
  PhiCmsPreviewWidgetPlugin,
  PhiCmsRenderIssue,
  PhiCmsRuntimeWidgetPlugin,
  PhiPreviewRenderPolicy,
  PhiRuntimeModuleRenderPolicies,
} from "../../types/cms-plugins";
import { PhiFlexVerticalLayout } from "../layouts/phi-flex-vertical-layout";
import {
  resolvePhiSlotChildSizingForConfig,
  type PhiSlotChildKind,
} from "../../plugins/runtime/slot-size-policy";
import { PhiSlotChildFrame } from "../../plugins/runtime/phi-slot-child-frame";
import { PhiCmsRegionContainer } from "../regions/phi-cms-region-container";
import { resolvePhiCmsSiderCollapseBarBrands } from "../regions/collapse-bar-brand";
import { phiCmsRegionRootLayoutPaintsGround } from "../regions/phi-cms-region-shell";
import {
  resolvePhiCmsRegionBandFrame,
  type PhiCmsPageBandFrameShellRegion,
} from "../../helpers/region-band-frame";
import type { PhiCmsPageBandFrame } from "../../types/cms-presets";
import { PhiCmsRenderErrorBoundary } from "./phi-cms-render-error-boundary";
import { PhiCmsRenderDiagnostic } from "./phi-cms-render-diagnostic";
import type { PhiResolvedRuntimeRenderRegistry } from "../../plugins/runtime-modules/contracts";
import {
  resolvePhiRuntimeLayoutPluginByTypeKey,
  resolvePhiRuntimeLayoutPluginConfigParser,
} from "../../plugins/runtime/layout-plugin-resolution";
import type { PhiCmsRegionConfig } from "../../types";
import {
  isPhiCmsPageOwnedRegion,
  resolvePhiCmsRegionKey,
} from "../../helpers/cms-region-keys";
import { splitPhiCmsLayoutNamespacedTypeKey } from "../../constants/cms-layout-types";
import {
  createPhiSignalAddress,
  readPhiSignalRouteSet,
} from "../../types/signals";
import {
  readPhiRuntimeTreeRenderMode,
  resolvePhiRuntimeWidgetImplementationMode,
  type PhiRuntimeWidgetImplementationMode,
} from "../../plugins/runtime-modules/render-mode";
import { filterPhiCmsRenderableTreeForViewer } from "../../helpers/cms-access-policy";
import {
  collectPhiCmsNodeFeatureNamespaces,
  readPhiCmsNodeVisibleWhen,
  readPhiCmsServerPageConditionState,
  resolvePhiCmsNodeVisibility,
  settlePhiCmsNodeRecordConditions,
} from "../../helpers/cms-node-visibility";
import { logRuntimeEvent } from "../../net/log";
import type {
  PhiRuntimeConditionExpression,
  PhiRuntimeFeatureState,
  PhiRuntimePageConditionState,
} from "../../types/runtime-condition";
import type { PhiResolvedLinkTargets } from "../../types/references";
import { PhiCmsNodeVisibilityGate } from "./clients/phi-cms-node-visibility-gate";
import { PhiRuntimeModuleRenderClientHost } from "../runtime/runtime-module-render-client-manifest";
import { PhiRuntimeModuleUiProviderHost } from "../runtime/runtime-module-ui-provider-client-manifest";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import { PhiRuntimeRenderClientType } from "../../constants/runtime-render-client-types";
import { isPhiCmsOverlayDeferredWhenClosed } from "../../types/cms-overlay";
import type { PhiCmsOverlayZones, PhiCmsOverlayZonesRequest } from "../../types/cms-overlay-zones";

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
 * What a Layout that `translatesOwnText` is handed to translate the text in its config with -- the
 * Collapsible's panel titles. The node's `NoTranslate` flag is the switch, as for a Widget, and the
 * renderer reads it so no Layout has to. Imported lazily like the passes below: translating is
 * `server-only` and this module is not. A text the catalogue has no answer for stays as written.
 */
export function createPhiLayoutOwnTextTranslator(
  plugin: { translatesOwnText?: true },
  node: Pick<PhiCmsLayoutRenderNode, "flags">,
  runtime: Pick<PhiBlockRuntime, "locale">,
): (texts: readonly string[]) => Promise<string[]> {
  if (!plugin.translatesOwnText || hasPhiFlag(node.flags, PhiCmsFlags.NoTranslate)) {
    return async (texts) => [...texts];
  }
  return async (texts) => {
    if (!texts.some((text) => text.trim())) {
      return [...texts];
    }
    const { trBulkForLocale } = await import("../../server-helpers/translate");
    const translated = await trBulkForLocale(runtime.locale.current, [...texts]);
    return texts.map((text, index) => (text.trim() ? translated[index]?.trim() || text : text));
  };
}

/*
 * The names a Sider's `<aside>` is announced by (`PhiCmsRegionShellInput.landmarkLabel`), in the reader's
 * language: two complementary landmarks without names cannot be told apart. Asked only where a Sider is
 * drawn, in one request, and imported lazily as the passes below are.
 */
const PHI_CMS_SIDER_LANDMARK_LABELS = { sider_left: "Sidebar", sider_right: "Secondary sidebar" } as const;

async function translatePhiCmsSiderLandmarkLabels(
  regionKeys: readonly string[],
  runtime: Pick<PhiBlockRuntime, "locale">,
): Promise<Partial<Record<keyof typeof PHI_CMS_SIDER_LANDMARK_LABELS, string>>> {
  const keys = (Object.keys(PHI_CMS_SIDER_LANDMARK_LABELS) as (keyof typeof PHI_CMS_SIDER_LANDMARK_LABELS)[])
    .filter((key) => regionKeys.includes(key));
  if (keys.length === 0) return {};
  const { trGlobalBulkForLocale, PHI_TR_CTX_WEB_UI_LABEL } = await import("../../server-helpers/translate");
  const translated = await trGlobalBulkForLocale(
    runtime.locale.current,
    keys.map((key) => PHI_CMS_SIDER_LANDMARK_LABELS[key]),
    PHI_TR_CTX_WEB_UI_LABEL,
  );
  return Object.fromEntries(keys.map((key, index) => [key, translated[index]?.trim() || PHI_CMS_SIDER_LANDMARK_LABELS[key]]));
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

function resolvePhiRuntimeWidgetRenderer(
  runtimePlugin: PhiCmsRuntimeWidgetPlugin<unknown> | null,
  previewPlugin: PhiCmsPreviewWidgetPlugin<unknown> | null,
  implementationMode: PhiRuntimeWidgetImplementationMode | null,
  previewPolicy: PhiPreviewRenderPolicy | null,
) {
  if (implementationMode === "runtime") {
    return runtimePlugin?.render ?? null;
  }
  if (implementationMode === "preview") {
    // Declared, not inferred: only `visualPlaceholder` draws the house placeholder, and a `custom`
    // policy without `renderPreview` stays a missing renderer. Imported where it is drawn, because this
    // renderer is on every route and the placeholder only ever stands in a Preview.
    if (previewPolicy === "visualPlaceholder") {
      return previewPlugin
        ? async ({ widget }: { widget: PhiCmsContentWidgetNode }) =>
            (await import("../../plugins/factories/widget-renderers"))
              .renderPhiWidgetPreviewPlaceholder(widget, previewPlugin.title)
        : null;
    }
    return previewPlugin?.renderPreview ?? null;
  }
  return null;
}

function resolvePhiRuntimeLayoutRenderer(
  plugin: PhiCmsLayoutPlugin<unknown>,
  policies: PhiRuntimeModuleRenderPolicies | undefined,
  renderMode: "live" | "preview" | "editor",
) {
  if (!policies) {
    return null;
  }
  if (renderMode === "live") {
    return policies.runtime === "custom" ? plugin.render : null;
  }
  if (renderMode === "preview") {
    return policies.preview === "runtimeReadOnly" ? plugin.render : null;
  }
  if (policies.authoring === "custom") {
    return plugin.renderEditor;
  }
  return policies.preview === "runtimeReadOnly" ? plugin.render : null;
}

function resolveLayoutRegistryType(type: string) {
  const { pluginKey, typeKey } = splitPhiCmsLayoutNamespacedTypeKey(type);
  return `${pluginKey}/${typeKey}`;
}

/**
 * A block that cannot be drawn, said to the person who can do something about it.
 *
 * In a workspace that is the author: the diagnostic sits in the block's own place, names the type and
 * the Module, and the hole is visible where it has to be repaired. On a live page it is Staff, who see
 * the same card without the notification (`PhiCmsRenderDiagnostic` with `live`): a config that slipped
 * past the checks where configs are made, a renderer that failed, a node the tree does not hold is a
 * failure nobody would see otherwise (owner, 2026-11-24). A Module switched off in the Area is not one
 * -- its blocks leave with it on purpose -- and stays absent for everybody. A visitor sees nothing: they
 * cannot switch a Module back on and have no business reading a Module id off a page, so the block is
 * simply absent and the rest of the page stands. The warning is written either way, which is where an
 * operator finds it.
 */
function renderCmsDiagnostic(
  issue: PhiCmsRenderIssue,
  renderMode: string,
  error?: unknown,
) {
  logRuntimeEvent("warn", "cms.render.block_not_renderable", {
    message: `${issue.kind} "${issue.type}" is not renderable (${issue.code}).`,
    pluginKey: issue.moduleId ?? null,
    targetType: issue.kind,
    targetId: issue.blockId == null ? null : String(issue.blockId),
    error,
    meta: { code: issue.code, detail: issue.detail ?? null, renderMode },
  });
  if (renderMode !== "live") return <PhiCmsRenderDiagnostic issue={issue} />;
  return issue.code === "missing-module" ? null : <PhiCmsRenderDiagnostic issue={issue} live />;
}

/**
 * A node whose condition reads a Module that could not be asked, said in the node's place.
 *
 * Absent features leave the condition `unavailable`, and `unavailable` is what the gate waits on for an
 * answer the browser may still give -- so a failed resolver used to look exactly like a node waiting:
 * nothing drawn, nothing said. The failure is the server's and is settled here, as a diagnostic on a
 * workspace and as a logged absence on a live page.
 */
function renderFeatureUnavailableDiagnostic(
  node: Pick<PhiCmsContentWidgetNode, "id" | "widgetType" | "config">,
  kind: PhiCmsRenderIssue["kind"],
  moduleId: PhiCmsRenderIssue["moduleId"],
  failures: ReadonlyMap<string, string>,
  namespaces: ReadonlySet<string>,
) {
  const detail = [...namespaces]
    .filter((namespace) => failures.has(namespace))
    .map((namespace) => `"${namespace}": ${failures.get(namespace)}`)
    .join(" ");
  return renderCmsDiagnostic({
    code: "feature-unavailable",
    kind,
    type: node.widgetType,
    blockId: node.id,
    moduleId,
    detail: `Its visibility reads features that could not be resolved. ${detail}`,
  }, readPhiRuntimeTreeRenderMode(node.config));
}

function hasFailedFeatureNamespace(
  namespaces: ReadonlySet<string>,
  failures: ReadonlyMap<string, string>,
) {
  for (const namespace of namespaces) {
    if (failures.has(namespace)) return true;
  }
  return false;
}

function wrapPhiRuntimeModuleUiProvider(
  node: ReactNode,
  type: string,
  ownerModuleIdsByType: ReadonlyMap<string, string>,
  registry: PhiResolvedRuntimeRenderRegistry,
) {
  const ownerModuleId = ownerModuleIdsByType.get(type) as PhiRuntimeModuleId | undefined;
  return ownerModuleId && registry.uiProviderModuleIds.has(ownerModuleId)
    ? <PhiRuntimeModuleUiProviderHost moduleId={ownerModuleId}>{node}</PhiRuntimeModuleUiProviderHost>
    : node;
}

export type PhiCmsLayoutRendererProps = {
  tree: PhiResolvedCmsRenderableTree;
  runtime: PhiBlockRuntime;
  regionClassName?: string;
  regionTypes?: number[];
  stackGap?: number | string;
  registry: PhiResolvedRuntimeRenderRegistry;
  /**
   * The Regions of the Area's Shell around a Page, where the Shell is drawn: a Page band takes the frame
   * its family's main band states for it (`resolvePhiCmsRegionBandFrame`). Absent or null where the Shell
   * is not drawn, and for a tree that is the Shell itself; only a frame of the Page's own stands then.
   */
  shellRegions?: readonly PhiCmsPageBandFrameShellRegion[] | null;
};

type PhiCmsRenderContext = Pick<PhiCmsLayoutRendererProps, "runtime" | "tree"> & {
  regionConfig?: PhiCmsRegionConfig;
  signalScope: Extract<PhiSignalScope, "area" | "page">;
  signalRuntime: PhiRenderableBlockRuntime;
  layoutPluginsByType: ReadonlyMap<string, PhiCmsLayoutPlugin<unknown>>;
  runtimeRegistry: PhiResolvedRuntimeRenderRegistry;
  signalParticipants: ReadonlySet<string>;
  /** What the active Modules reported for the namespaces this tree asks about, or null if it asks none. */
  features: PhiRuntimeFeatureState | null;
  /** The namespaces this tree asked about that have no answer, with the reason. */
  featureFailures: ReadonlyMap<string, string>;
  /**
   * The fields of the record the Page is about, as its `record` conditions read them; null on a Page
   * about no record, or where no node of the tree asks.
   */
  recordFields: Readonly<Record<string, unknown>> | null;
  /** Where this tree's Page targets lead, resolved in one pass, or null if it links to none. */
  links: PhiResolvedLinkTargets | null;
};

type PhiRenderedChildEntry = {
  slotIndex: number;
  sortOrder: number;
  id: PhiCmsInstanceId;
  kind: "layout" | "widget";
  element: ReactNode;
};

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

/**
 * A Widget node, carrying what its Widget declares about the block where the node says nothing.
 *
 * Applied once, here, so there is one config and not two: the slot frame draws the block from the
 * node's config, the Widget renders from the same config parsed, and until this existed the two could
 * disagree -- a Form Widget declaring the reading measure as its cap rendered uncapped wherever a
 * Preset placed it, because the Preset writes its nodes by hand and the frame never saw the Widget's
 * answer. The Builder already merges the same defaults when it creates a node and when it edits one.
 *
 * Shallow, per key, and only the block base: see `widgetBlockDefaultsByType`.
 */
export function applyPhiWidgetBlockDefaults(
  widget: PhiCmsContentWidgetNode,
  blockDefaultsByType: ReadonlyMap<string, Partial<PhiRenderableBlockBase>>,
): PhiCmsContentWidgetNode {
  const defaults = blockDefaultsByType.get(widget.widgetType);
  if (!defaults) {
    return widget;
  }
  return {
    ...widget,
    config: { ...defaults, ...widget.config } as PhiCmsContentWidgetNode["config"],
  };
}

function buildLayoutNodeResolver(
  tree: PhiResolvedCmsRenderableTree,
  blockDefaultsByType: ReadonlyMap<string, Partial<PhiRenderableBlockBase>>,
) {
  const childWidgetsByParent = new Map<PhiCmsInstanceId, PhiCmsContentWidgetNode[]>();
  const childLayoutsByParent = new Map<PhiCmsInstanceId, typeof tree.layoutNodes>();

  for (const rawWidget of tree.contentWidgets) {
    const widget = applyPhiWidgetBlockDefaults(rawWidget, blockDefaultsByType);
    const current = childWidgetsByParent.get(widget.parentLayoutNodeId) ?? [];
    current.push(widget);
    childWidgetsByParent.set(widget.parentLayoutNodeId, current);
  }

  for (const layout of tree.layoutNodes) {
    if (layout.parentLayoutNodeId == null) {
      continue;
    }

    const current = childLayoutsByParent.get(layout.parentLayoutNodeId) ?? [];
    current.push(layout);
    childLayoutsByParent.set(layout.parentLayoutNodeId, current);
  }

  const sortNodes = <T extends { sortOrder: number; id: PhiCmsInstanceId }>(nodes: T[]) =>
    nodes.sort((left, right) => left.sortOrder - right.sortOrder || comparePhiCmsInstanceIds(left.id, right.id));

  for (const widgets of childWidgetsByParent.values()) {
    sortNodes(widgets);
  }
  for (const layouts of childLayoutsByParent.values()) {
    sortNodes(layouts);
  }

  const layoutById = new Map(tree.layoutNodes.map((widget) => [widget.id, widget]));

  function createNode(layoutId: PhiCmsInstanceId): PhiCmsLayoutRenderNode | null {
    const layout = layoutById.get(layoutId);
    if (!layout) {
      return null;
    }

    const childLayouts = (childLayoutsByParent.get(layout.id) ?? [])
      .map((candidate) => createNode(candidate.id))
      .filter((candidate): candidate is PhiCmsLayoutRenderNode => candidate !== null);

    const childWidgets = childWidgetsByParent.get(layout.id) ?? [];

    return {
      ...layout,
      childLayouts,
      childWidgets,
    };
  }

  return createNode;
}

function buildLayoutTree(
  tree: PhiResolvedCmsRenderableTree,
  blockDefaultsByType: ReadonlyMap<string, Partial<PhiRenderableBlockBase>>,
) {
  const createNode = buildLayoutNodeResolver(tree, blockDefaultsByType);
  return tree.regions
    .slice()
    .sort((left, right) => left.sortOrder - right.sortOrder || left.id - right.id)
    .map((region) => ({
      region,
      root: createNode(region.rootLayoutNodeId),
    }))
    .filter((entry) => {
      if (entry.root !== null) return true;
      // A Region that names a root the tree does not hold is a stored inconsistency; the Region cannot
      // be drawn, and it must not pass for a Region with nothing in it.
      logRuntimeEvent("warn", "cms.render.region_root_missing", {
        message: `Region ${entry.region.id} names root layout node ${entry.region.rootLayoutNodeId}, which the tree does not contain.`,
        targetType: "region",
        targetId: String(entry.region.id),
        meta: { regionType: entry.region.regionType, rootLayoutNodeId: String(entry.region.rootLayoutNodeId) },
      });
      return false;
    });
}

/** Everything one Overlay's zones are rendered from, computed once per tree. */
export type PhiCmsOverlayRenderContext = {
  tree: PhiResolvedCmsRenderableTree;
  runtime: PhiBlockRuntime;
  registry: PhiResolvedRuntimeRenderRegistry;
  signalScope: Extract<PhiSignalScope, "area" | "page">;
  createNode: ReturnType<typeof buildLayoutNodeResolver>;
  signalParticipants: Set<string>;
  signalRuntime: PhiRenderableBlockRuntime;
  features: PhiRuntimeFeatureState | null;
  featureFailures: ReadonlyMap<string, string>;
  recordFields: Readonly<Record<string, unknown>> | null;
  links: Awaited<ReturnType<typeof resolvePhiCmsTreeLinkTargets>>;
};

export async function preparePhiCmsOverlayRenderContext({
  tree,
  runtime,
  registry,
  signalScope,
}: {
  tree: PhiResolvedCmsRenderableTree;
  runtime: PhiBlockRuntime;
  registry: PhiResolvedRuntimeRenderRegistry;
  signalScope: Extract<PhiSignalScope, "area" | "page">;
}): Promise<PhiCmsOverlayRenderContext> {
  const [featureResolution, recordFields, links, translatedTree] = await Promise.all([
    resolvePhiCmsTreeFeatures(tree, registry, runtime),
    resolvePhiCmsTreeRecordConditionFields(tree, registry, runtime),
    resolvePhiCmsTreeLinkTargets(tree, runtime),
    translatePhiCmsTreeWidgetTexts(tree, registry, runtime),
  ]);
  return {
    tree: translatedTree,
    runtime,
    registry,
    signalScope,
    createNode: buildLayoutNodeResolver(translatedTree, registry.widgetBlockDefaultsByType),
    // From the whole tree, not the Overlay alone: a block is a participant when anything in the tree
    // addresses it, and that is the same answer whether the zones render with the page or on demand.
    signalParticipants: resolvePhiTreeSignalParticipants(tree),
    signalRuntime: {
      siteKey: runtime.site.key,
      publicUrl: runtime.site.publicUrl ?? null,
      defaultLang: runtime.locale.current,
      area: runtime.area,
      pageKey: runtime.page?.path ?? null,
    },
    features: featureResolution.features,
    featureFailures: featureResolution.failures,
    recordFields,
    links,
  };
}

/** One Overlay's header, body and footer, or null where its body cannot be drawn. */
export function renderPhiCmsOverlayZones(
  context: PhiCmsOverlayRenderContext,
  overlay: PhiCmsOverlayNode,
): PhiCmsOverlayZones | null {
  const { tree, runtime, registry, signalScope, createNode, signalParticipants, signalRuntime } = context;
  // A stored tabbed Header that breaks its binding shows as invalid settings in the header zone, never as a thrown render.
  const headerFindings = checkDialogHeaderTabs(tree, overlay, signalScope);
  const layoutPluginsByType = registry.layoutPluginsByType;
  const renderRoot = (layoutId: PhiCmsInstanceId | null, zone: "header" | "body" | "footer") => {
    if (layoutId == null) return null;
    const root = createNode(layoutId);
    if (!root) {
      // The Overlay names a root the tree does not hold: a stored inconsistency, not an empty zone.
      return renderCmsDiagnostic({
        code: "missing-node",
        kind: "layout",
        type: `overlay:${overlay.overlayType}`,
        blockId: overlay.id,
        detail: `The ${zone} zone names layout node ${layoutId}, which the tree does not contain.`,
      }, readPhiRuntimeTreeRenderMode(overlay.config));
    }
    return wrapPhiRenderedSlotChild(renderLayoutNode(root, {
      runtime,
      tree,
      regionConfig: undefined,
      signalScope,
      signalRuntime,
      layoutPluginsByType,
      runtimeRegistry: registry,
      signalParticipants,
      features: context.features,
      featureFailures: context.featureFailures,
      recordFields: context.recordFields,
      links: context.links,
    }), {
      kind: "layout",
      blockId: root.id,
      config: root.config as Partial<PhiRenderableBlock> | null | undefined,
      key: `overlay-${zone}-layout-${root.id}`,
      typeKey: root.widgetType,
      moduleId: registry.ownerModuleIdByLayoutType.get(resolveLayoutRegistryType(root.widgetType)) ?? null,
      signalScope,
      signalRuntime,
      signalParticipant:
        signalParticipants.has(createPhiSignalAddress("cms", root.id)) ||
        layoutPluginsByType.get(resolveLayoutRegistryType(root.widgetType))?.runtimeSignals != null,
    });
  };
  const header = headerFindings.length
    ? renderCmsDiagnostic({
      code: "invalid-config",
      kind: "layout",
      type: `overlay:${overlay.overlayType}`,
      blockId: overlay.id,
      detail: headerFindings.join(" "),
    }, readPhiRuntimeTreeRenderMode(overlay.config))
    : renderRoot(overlay.headerLayoutNodeId, "header");
  const body = renderRoot(overlay.bodyLayoutNodeId, "body");
  const footer = renderRoot(overlay.footerLayoutNodeId, "footer");
  if (!body ||
    (overlay.headerLayoutNodeId != null && !header) ||
    (overlay.footerLayoutNodeId != null && !footer)) return null;
  return { header, body, footer };
}

/**
 * The tree's Overlays, each with its zones -- or, closed, with what it needs to ask for them.
 *
 * Given `deferredOrigin`, an Overlay that is not `eager` ships no zones: its Client container asks the
 * Site's Server Action for them the first time it opens (`types/cms-overlay-zones.ts`). An `eager` one
 * still renders here, because its policy is that the content is mounted before anyone opens it. Without
 * `deferredOrigin` -- a page-level Overlay, for now -- the zones render with the page as before.
 *
 * A deferred Overlay is kept when its zones' root nodes exist; whether the body then draws anything is
 * answered when it is asked for, which is the one difference from rendering it here.
 */
export async function PhiCmsOverlayRenderer({
  tree,
  runtime,
  registry,
  signalScope,
  deferredOrigin,
}: {
  tree: PhiResolvedCmsRenderableTree;
  runtime: PhiBlockRuntime;
  registry: PhiResolvedRuntimeRenderRegistry;
  signalScope: Extract<PhiSignalScope, "area" | "page">;
  deferredOrigin?: Omit<PhiCmsOverlayZonesRequest, "overlayId">;
}) {
  const overlays = tree.overlays
    .slice()
    .sort((left, right) => left.sortOrder - right.sortOrder || comparePhiCmsInstanceIds(left.id, right.id));
  const defers = (overlay: PhiCmsOverlayNode) => deferredOrigin != null &&
    isPhiCmsOverlayDeferredWhenClosed(overlay);
  const context = overlays.some((overlay) => !defers(overlay))
    ? await preparePhiCmsOverlayRenderContext({ tree, runtime, registry, signalScope })
    : null;
  const createNode = context?.createNode ?? buildLayoutNodeResolver(tree, registry.widgetBlockDefaultsByType);

  return overlays.map((overlay) => {
    const common = {
      overlayId: overlay.id,
      overlayType: overlay.overlayType,
      config: overlay.config,
      signalScope,
    };
    if (deferredOrigin != null && defers(overlay)) {
      const exists = (layoutId: PhiCmsInstanceId | null) => layoutId == null || createNode(layoutId) != null;
      if (overlay.bodyLayoutNodeId == null || !exists(overlay.bodyLayoutNodeId) ||
        !exists(overlay.headerLayoutNodeId) || !exists(overlay.footerLayoutNodeId)) return null;
      return (
        <PhiRuntimeModuleRenderClientHost
          key={`overlay-${overlay.id}`}
          type={PhiRuntimeRenderClientType.OverlayContainer}
          componentProps={{ ...common, deferredZones: { ...deferredOrigin, overlayId: overlay.id } }}
        />
      );
    }
    const zones = context ? renderPhiCmsOverlayZones(context, overlay) : null;
    if (!zones) return null;
    return (
      <PhiRuntimeModuleRenderClientHost
        key={`overlay-${overlay.id}`}
        type={PhiRuntimeRenderClientType.OverlayContainer}
        componentProps={{ ...common, ...zones }}
      />
    );
  });
}

function renderContentWidget(
  widget: PhiCmsContentWidgetNode,
  context: PhiCmsRenderContext,
): ReactNode {
  const renderMode = readPhiRuntimeTreeRenderMode(widget.config);
  const policies = context.runtimeRegistry.widgetRenderPoliciesByType.get(widget.widgetType);
  const implementationMode = policies
    ? resolvePhiRuntimeWidgetImplementationMode(policies, renderMode)
    : null;
  const runtimePlugin = implementationMode === "runtime"
    ? context.runtimeRegistry.runtimeWidgetPluginsByType.get(widget.widgetType) ?? null
    : null;
  const previewPlugin = implementationMode === "preview"
    ? context.runtimeRegistry.previewWidgetPluginsByType.get(widget.widgetType) ?? null
    : null;
  const widgetPlugin = runtimePlugin ?? previewPlugin;
  // Bound content that was never published is not on the live Site, and neither is its Widget.
  if (
    renderMode === "live" &&
    widgetPlugin &&
    isPhiCmsWidgetContentUnpublished(widgetPlugin.contentBinding, widget, {
      aboutRecord: context.runtime.page?.record != null,
    })
  ) {
    return null;
  }

  if (widgetPlugin) {
    try {
      const renderWidget = resolvePhiRuntimeWidgetRenderer(
        runtimePlugin,
        previewPlugin,
        implementationMode,
        policies?.preview ?? null,
      );
      const moduleId = context.runtimeRegistry.ownerModuleIdByWidgetType.get(widget.widgetType) ?? null;
      if (!renderWidget) {
        return renderCmsDiagnostic({
          code: "missing-renderer",
          kind: "widget",
          type: widget.widgetType,
          blockId: widget.id,
          moduleId,
          detail: `The declared ${renderMode} render policy has no runtime implementation.`,
        }, renderMode);
      }
      const rendered = normalizeRenderedCmsNode(renderWidget({
        widget,
        runtime: context.runtime,
        tree: context.tree,
        regionConfig: context.regionConfig,
        config: widgetPlugin.parseConfig(widget.config),
        registry: context.runtimeRegistry,
        features: context.features,
        links: context.links,
      }), {
        kind: "widget",
        id: widget.id,
        typeKey: widget.widgetType,
        renderMode,
        moduleId,
      });
      return wrapPhiRuntimeModuleUiProvider(
        rendered,
        widget.widgetType,
        context.runtimeRegistry.ownerModuleIdByWidgetType,
        context.runtimeRegistry,
      );
    } catch (error) {
      return renderCmsDiagnostic({
        code: resolvePhiRenderFailureCode(error),
        kind: "widget",
        type: widget.widgetType,
        blockId: widget.id,
        moduleId: context.runtimeRegistry.ownerModuleIdByWidgetType.get(widget.widgetType) ?? null,
        detail: error instanceof Error ? error.message : String(error),
      }, renderMode, error);
    }
  }

  const implementationIssue = implementationMode === "runtime"
    ? context.runtimeRegistry.runtimeWidgetRenderIssuesByType.get(widget.widgetType)
    : implementationMode === "preview"
      ? context.runtimeRegistry.previewWidgetRenderIssuesByType.get(widget.widgetType)
      : null;
  const registryIssue = implementationIssue ??
    context.runtimeRegistry.renderIssuesByWidgetType.get(widget.widgetType);
  return renderCmsDiagnostic({
    code: registryIssue?.code ?? "missing-renderer",
    kind: "widget",
    type: widget.widgetType,
    blockId: widget.id,
    moduleId:
      registryIssue?.moduleId ??
      context.runtimeRegistry.ownerModuleIdByWidgetType.get(widget.widgetType) ??
      null,
    detail: registryIssue?.detail ?? "Widget is missing from the resolved runtime registry.",
  }, renderMode);
}

function isRenderableNode(node: ReactNode) {
  return node !== null && node !== undefined && node !== false;
}

function isThenable<T>(value: T | Promise<T>): value is Promise<T> {
  return typeof value === "object" && value !== null && "then" in value;
}

function isRenderableElementType(type: unknown) {
  return (
    typeof type === "string" ||
    typeof type === "function" ||
    (typeof type === "object" && type !== null && "$$typeof" in type)
  );
}

function renderInvalidCmsNodeDiagnostic(
  kind: PhiCmsRenderIssue["kind"],
  id: PhiCmsInstanceId,
  typeKey: string,
  renderMode: string,
  moduleId?: PhiCmsRenderIssue["moduleId"],
) {
  return renderCmsDiagnostic({
    code: "invalid-render-output",
    kind,
    type: typeKey,
    blockId: id,
    moduleId,
    detail: `Invalid ${renderMode} render output.`,
  }, renderMode);
}

function normalizeRenderedCmsNode(
  node: ReactNode,
  meta: {
    kind: PhiCmsRenderIssue["kind"];
    id: PhiCmsInstanceId;
    typeKey: string;
    renderMode: string;
    moduleId?: PhiCmsRenderIssue["moduleId"];
  },
): ReactNode {
  if (isThenable(node)) {
    return Promise.resolve(node)
      .then((resolvedNode) => normalizeRenderedCmsNode(resolvedNode, meta))
      .catch((error) => renderCmsDiagnostic({
        code: "render-failed",
        kind: meta.kind,
        type: meta.typeKey,
        blockId: meta.id,
        moduleId: meta.moduleId,
        detail: error instanceof Error ? error.message : String(error),
      }, meta.renderMode, error)) as unknown as ReactNode;
  }

  if (isValidElement(node) && !isRenderableElementType(node.type)) {
    return renderInvalidCmsNodeDiagnostic(meta.kind, meta.id, meta.typeKey, meta.renderMode, meta.moduleId);
  }

  return node;
}

function withLayoutRenderKey(node: ReactNode, key: string) {
  return isValidElement(node) ? cloneElement(node as ReactElement<Record<string, unknown>>, { key } as never) : node;
}

/** What a Widget that threw while rendering on the server reports in its place. */
export function buildPhiRenderFailureIssue(
  error: unknown,
  options: {
    kind: PhiSlotChildKind;
    typeKey?: string | null;
    blockId?: PhiCmsInstanceId | null;
    moduleId?: PhiCmsRenderIssue["moduleId"];
  },
): PhiCmsRenderIssue {
  return {
    code: resolvePhiRenderFailureCode(error),
    kind: options.kind,
    type: options.typeKey ?? "unknown",
    blockId: options.blockId,
    moduleId: options.moduleId,
    detail: error instanceof Error ? error.message : String(error),
  };
}

function wrapPhiRenderedSlotChild(
  node: ReactNode,
  options: {
    kind: PhiSlotChildKind;
    slotSizePolicy?: PhiCmsRuntimeWidgetPlugin<unknown>["slotSizePolicy"] | PhiCmsLayoutPlugin<unknown>["slotSizePolicy"];
    surfacePolicy?: PhiSurfacePolicy | null;
    blockId?: PhiCmsInstanceId | null;
    config?: Partial<PhiRenderableBlock> | null | undefined;
    key: string;
    typeKey: string;
    moduleId?: PhiCmsRenderIssue["moduleId"];
    signalScope: Extract<PhiSignalScope, "area" | "page">;
    signalRuntime: PhiRenderableBlockRuntime;
    signalParticipant?: boolean;
    visibleWhen?: PhiRuntimeConditionExpression | null;
    page?: PhiRuntimePageConditionState | null;
    features?: PhiRuntimeFeatureState | null;
  },
): ReactNode {
  if (!isRenderableNode(node)) {
    return node;
  }
  // On a live page a failed block's diagnostic is Staff's alone (`PhiCmsRenderDiagnostic`).
  const live = readPhiRuntimeTreeRenderMode((options.config ?? {}) as Record<string, unknown>) === "live";

  if (isThenable(node)) {
    /*
     * A Widget that fails while rendering on the server fails alone.
     *
     * The Error Boundary below is a Client Component, and a Client Boundary cannot catch what is thrown
     * inside an async Server Component: the rejection travels up the RSC stream, React abandons the
     * server render and Next falls back to rendering the entire route in the browser. One Widget losing
     * a `fetch` took the whole page's server rendering with it, and the page then said nothing about
     * which Widget it was. Caught here, where the rejection is, it becomes the same diagnostic the
     * Client Boundary shows -- and everything else on the page still renders on the server.
     */
    return node.then(
      (resolvedNode) => wrapPhiRenderedSlotChild(resolvedNode, options),
      (error: unknown) => wrapPhiRenderedSlotChild(
        <PhiCmsRenderDiagnostic issue={buildPhiRenderFailureIssue(error, options)} live={live} />,
        options,
      ),
    ) as unknown as ReactNode;
  }

  const framed = (
    <PhiSlotChildFrame
      key={options.key}
      kind={options.kind}
      slotSizePolicy={options.slotSizePolicy}
      surfacePolicy={options.surfacePolicy}
      blockId={options.blockId}
      config={options.config}
      runtime={options.signalRuntime}
      signalScope={options.signalScope}
      signalParticipant={options.signalParticipant}
    >
      <PhiCmsRenderErrorBoundary
        kind={options.kind}
        blockId={options.blockId}
        typeKey={options.typeKey}
        moduleId={options.moduleId}
        live={live}
      >
        {node}
      </PhiCmsRenderErrorBoundary>
    </PhiSlotChildFrame>
  );

  /*
   * The gate goes outside the slot frame, so a node that stays away takes its frame with it. Inside it,
   * the frame would still be in the slot -- an empty box between two visible ones, which a Layout with
   * a gap shows as a hole the size of the node that is not there.
   */
  return options.visibleWhen
    ? (
      <PhiCmsNodeVisibilityGate
        key={options.key}
        /*
         * What the frame inside sizes like, said out here where the slot can read it. Resolved from the
         * three values rather than from the frame element, so nothing of the frame's props is shared
         * into a second element -- see `resolvePhiSlotChildSizingForConfig`.
         */
        slotChildSizing={resolvePhiSlotChildSizingForConfig(
          options.kind,
          options.slotSizePolicy,
          options.config,
        )}
        visibleWhen={options.visibleWhen}
        receiver={options.blockId != null ? createPhiSignalAddress("cms", options.blockId) : null}
        page={options.page ?? null}
        features={options.features ?? null}
      >
        {framed}
      </PhiCmsNodeVisibilityGate>
    )
    : framed;
}

/**
 * A child's condition with its `record` parts answered here (`settlePhiCmsNodeRecordConditions`), or
 * `false` where they already rule the child out. The live Site leaves out a node that asks about a record
 * the Page is not about; a Preview or the canvas draws it.
 */
function readRenderedChildVisibleWhen(
  child: { config: Record<string, unknown> },
  context: PhiCmsRenderContext,
) {
  return settlePhiCmsNodeRecordConditions(readPhiCmsNodeVisibleWhen(child.config), {
    fields: context.recordFields,
    live: readPhiRuntimeTreeRenderMode(child.config) === "live",
  });
}

function buildRenderedChildEntries(
  node: PhiCmsLayoutRenderNode,
  context: PhiCmsRenderContext,
): PhiRenderedChildEntry[] {
  const page = readPhiCmsServerPageConditionState(context.runtime);
  const features = context.features;
  const failures = context.featureFailures;
  return [
    ...node.childLayouts.flatMap((child): PhiRenderedChildEntry[] => {
      const visibleWhen = readRenderedChildVisibleWhen(child, context);
      if (visibleWhen === false) return [];
      const visibility = resolvePhiCmsNodeVisibility(visibleWhen, page, features);
      if (visibility === "omit") return [];
      const resolvedLayoutPlugin = resolvePhiRuntimeLayoutPluginByTypeKey(child.widgetType, context.layoutPluginsByType);
      const layoutPlugin = resolvedLayoutPlugin;
      const namespaces = collectPhiCmsNodeFeatureNamespaces(visibleWhen);
      if (visibility === "gate" && hasFailedFeatureNamespace(namespaces, failures)) {
        return [{
          slotIndex: child.slotIndex,
          sortOrder: child.sortOrder,
          id: child.id,
          kind: "layout" as const,
          element: renderFeatureUnavailableDiagnostic(
            child,
            "layout",
            context.runtimeRegistry.ownerModuleIdByLayoutType.get(resolveLayoutRegistryType(child.widgetType)) ?? null,
            failures,
            namespaces,
          ),
        }];
      }

      return [{
        slotIndex: child.slotIndex,
        sortOrder: child.sortOrder,
        id: child.id,
        kind: "layout" as const,
        element: wrapPhiRenderedSlotChild(renderLayoutNode(child, context), {
          kind: "layout",
          slotSizePolicy: layoutPlugin?.slotSizePolicy,
          blockId: child.id,
          config: child.config as Partial<PhiRenderableBlock> | null | undefined,
          key: `layout-${child.id}`,
          typeKey: child.widgetType,
          moduleId: context.runtimeRegistry.ownerModuleIdByLayoutType.get(resolveLayoutRegistryType(child.widgetType)) ?? null,
          signalScope: context.signalScope,
          signalRuntime: context.signalRuntime,
          signalParticipant:
            context.signalParticipants.has(createPhiSignalAddress("cms", child.id)) ||
            layoutPlugin?.runtimeSignals != null,
          visibleWhen: visibility === "gate" ? visibleWhen : null,
          page,
          features,
        }),
      }];
    }),
    ...node.childWidgets.flatMap((child): PhiRenderedChildEntry[] => {
      const visibleWhen = readRenderedChildVisibleWhen(child, context);
      if (visibleWhen === false) return [];
      const visibility = resolvePhiCmsNodeVisibility(visibleWhen, page, features);
      if (visibility === "omit") return [];
      const namespaces = collectPhiCmsNodeFeatureNamespaces(visibleWhen);
      if (visibility === "gate" && hasFailedFeatureNamespace(namespaces, failures)) {
        return [{
          slotIndex: child.slotIndex,
          sortOrder: child.sortOrder,
          id: child.id,
          kind: "widget" as const,
          element: renderFeatureUnavailableDiagnostic(
            child,
            "widget",
            context.runtimeRegistry.ownerModuleIdByWidgetType.get(child.widgetType) ?? null,
            failures,
            namespaces,
          ),
        }];
      }
      return [{
        slotIndex: child.slotIndex,
        sortOrder: child.sortOrder,
        id: child.id,
        kind: "widget" as const,
        element: wrapPhiRenderedSlotChild(renderContentWidget(child, context), {
          kind: "widget",
          slotSizePolicy: context.runtimeRegistry.widgetSlotSizePoliciesByType.get(child.widgetType),
          surfacePolicy: context.runtimeRegistry.widgetSurfacePoliciesByType.get(child.widgetType),
          blockId: child.id,
          config: child.config as Partial<PhiRenderableBlock> | null | undefined,
          key: `widget-${child.id}`,
          typeKey: child.widgetType,
          moduleId: context.runtimeRegistry.ownerModuleIdByWidgetType.get(child.widgetType) ?? null,
          signalScope: context.signalScope,
          signalRuntime: context.signalRuntime,
          signalParticipant:
            context.signalParticipants.has(createPhiSignalAddress("cms", child.id)) ||
            context.runtimeRegistry.runtimeWidgetPluginsByType.get(child.widgetType)?.runtimeSignals != null ||
            context.runtimeRegistry.previewWidgetPluginsByType.get(child.widgetType)?.runtimeSignals != null,
          visibleWhen: visibility === "gate" ? visibleWhen : null,
          page,
          features,
        }),
      }];
    }),
  ].sort((left, right) => left.sortOrder - right.sortOrder || comparePhiCmsInstanceIds(left.id, right.id));
}

function renderChildren(
  node: PhiCmsLayoutRenderNode,
  context: PhiCmsRenderContext,
) {
  return buildRenderedChildEntries(node, context)
    .filter((entry) => isRenderableNode(entry.element))
    .map((entry) => withLayoutRenderKey(entry.element, `${entry.kind}-${entry.id}`));
}

function buildSequentialSlots(entries: readonly PhiRenderedChildEntry[]) {
  return entries
    .filter((entry) => isRenderableNode(entry.element))
    .reduce<ReactNode[]>((slots, entry) => {
      slots[entry.slotIndex] = withLayoutRenderKey(entry.element, `${entry.kind}-${entry.id}`);
      return slots;
    }, []);
}

function renderSequentialSlotChildren(
  node: PhiCmsLayoutRenderNode,
  context: PhiCmsRenderContext,
) {
  return buildSequentialSlots(buildRenderedChildEntries(node, context));
}

async function renderResolvedSequentialSlotChildren(
  node: PhiCmsLayoutRenderNode,
  context: PhiCmsRenderContext,
) {
  const entries = buildRenderedChildEntries(node, context);

  const resolvedEntries = await Promise.all(
    entries.map(async (entry) => ({
      ...entry,
      element: await Promise.resolve(entry.element as unknown as Promise<ReactNode> | ReactNode),
    })),
  );

  return buildSequentialSlots(resolvedEntries);
}

function renderLayoutNode(
  node: PhiCmsLayoutRenderNode,
  context: PhiCmsRenderContext,
): ReactNode {
  const resolvedLayoutPlugin = resolvePhiRuntimeLayoutPluginByTypeKey(node.widgetType, context.layoutPluginsByType);
  const layoutPlugin = resolvedLayoutPlugin;
  const registryType = resolveLayoutRegistryType(node.widgetType);
  const moduleId = context.runtimeRegistry.ownerModuleIdByLayoutType.get(registryType) ?? null;

  if (layoutPlugin) {
    try {
      const renderMode =
        node.config.renderMode === "preview" || node.config.renderMode === "editor"
          ? node.config.renderMode
          : "live";
      const renderLayout = resolvePhiRuntimeLayoutRenderer(
        layoutPlugin,
        context.runtimeRegistry.layoutRenderPoliciesByType.get(registryType),
        renderMode,
      );
      const parseLayoutConfig = resolvePhiRuntimeLayoutPluginConfigParser(
        layoutPlugin,
      );
      if (!renderLayout) {
        return renderCmsDiagnostic({
          code: "missing-renderer",
          kind: "layout",
          type: node.widgetType,
          blockId: node.id,
          moduleId,
          detail: `No ${renderMode} renderer is declared.`,
        }, renderMode);
      }
      const rendered = renderLayout({
        node,
        runtime: context.runtime,
        tree: context.tree,
        regionConfig: context.regionConfig,
        config: parseLayoutConfig ? parseLayoutConfig(node.config) : layoutPlugin.parseConfig(node.config),
        renderChildren: (targetNode) => renderChildren(targetNode, context),
        renderSequentialSlotChildren: (targetNode) => renderSequentialSlotChildren(targetNode, context),
        renderResolvedSequentialSlotChildren: (targetNode) => renderResolvedSequentialSlotChildren(targetNode, context),
        translateOwnText: createPhiLayoutOwnTextTranslator(layoutPlugin, node, context.runtime),
      });
      const normalizedRendered = normalizeRenderedCmsNode(rendered, {
        kind: "layout",
        id: node.id,
        typeKey: node.widgetType,
        renderMode,
        moduleId,
      });
      return wrapPhiRuntimeModuleUiProvider(
        normalizedRendered,
        registryType,
        context.runtimeRegistry.ownerModuleIdByLayoutType,
        context.runtimeRegistry,
      );
    } catch (error) {
      return renderCmsDiagnostic({
        code: resolvePhiRenderFailureCode(error),
        kind: "layout",
        type: node.widgetType,
        blockId: node.id,
        moduleId,
        detail: error instanceof Error ? error.message : String(error),
      }, readPhiRuntimeTreeRenderMode(node.config), error);
    }
  }

  /*
   * A Layout that cannot be drawn takes its frame with it, not its content.
   *
   * The children are somebody's text and pictures and belong to the Page, while the Layout only said
   * how they sit. Dropping the subtree with the frame was the older answer and the more destructive
   * one: switching a Module off could empty a Page that has nothing to do with that Module. They are
   * stacked plainly instead -- unstyled rather than invisible.
   */
  const registryIssue = context.runtimeRegistry.renderIssuesByLayoutType.get(registryType);
  const layoutRenderMode = readPhiRuntimeTreeRenderMode(node.config);
  const diagnostic = renderCmsDiagnostic({
    code: registryIssue?.code ?? "missing-renderer",
    kind: "layout",
    type: node.widgetType,
    blockId: node.id,
    moduleId: registryIssue?.moduleId ?? moduleId,
    detail: registryIssue?.detail ?? "Layout is missing from the resolved runtime registry.",
  }, layoutRenderMode);
  const orphanedChildren = renderChildren(node, context);

  if (orphanedChildren.length === 0) {
    return diagnostic;
  }

  return (
    <div
      data-phi-cms-orphaned-layout={node.widgetType}
      style={{ display: "flex", flexDirection: "column", gap: 21, width: "100%", minWidth: 0 }}
    >
      {diagnostic}
      {orphanedChildren}
    </div>
  );
}

export async function PhiCmsLayoutRenderer({
  tree,
  runtime,
  regionClassName,
  regionTypes,
  stackGap = 21,
  registry,
  shellRegions = null,
}: PhiCmsLayoutRendererProps) {
  const viewerTree = filterPhiCmsRenderableTreeForViewer({
    tree,
    viewer: runtime.viewer,
    registry,
  });
  const [{ features, failures: featureFailures }, recordFields, links, filteredTree] = await Promise.all([
    resolvePhiCmsTreeFeatures(viewerTree, registry, runtime),
    resolvePhiCmsTreeRecordConditionFields(viewerTree, registry, runtime),
    resolvePhiCmsTreeLinkTargets(viewerTree, runtime),
    translatePhiCmsTreeWidgetTexts(viewerTree, registry, runtime),
  ]);
  const signalParticipants = resolvePhiTreeSignalParticipants(filteredTree);
  const allowedRegionTypes = regionTypes ? new Set(regionTypes) : null;
  const layoutPluginsByType = registry.layoutPluginsByType;
  const resolvedRegions = buildLayoutTree(filteredTree, registry.widgetBlockDefaultsByType).filter(({ region }) =>
    allowedRegionTypes ? allowedRegionTypes.has(region.regionType) : true,
  );
  const renderableRegions = resolvedRegions.filter(({ root }) => root != null);

  if (renderableRegions.length === 0) {
    return null;
  }

  const siderLandmarkLabels = await translatePhiCmsSiderLandmarkLabels(
    renderableRegions.map(({ region }) => resolvePhiCmsRegionKey(region.regionType) ?? "content"),
    runtime,
  );

  const collapseBarBrands = await resolvePhiCmsSiderCollapseBarBrands(
    renderableRegions.map(({ region }) => ({
      regionKey: resolvePhiCmsRegionKey(region.regionType) ?? "content",
      config: region.config,
    })),
    runtime,
    links,
  );

  const renderedRegions = renderableRegions.map(({ region, root }) => {
    const regionKey = resolvePhiCmsRegionKey(region.regionType) ?? "content";
    // A Sider whose stored Brand cannot be read is said in its place, as a Widget that cannot be is.
    const collapseBarBrandFailure = collapseBarBrands.failures[regionKey];
    if (collapseBarBrandFailure !== undefined) {
      return renderCmsDiagnostic({
        code: resolvePhiRenderFailureCode(collapseBarBrandFailure),
        kind: "layout",
        type: regionKey,
        detail: collapseBarBrandFailure instanceof Error ? collapseBarBrandFailure.message : String(collapseBarBrandFailure),
      }, root ? readPhiRuntimeTreeRenderMode(root.config) : "live", collapseBarBrandFailure);
    }
    /*
     * The band's frame (SHELL.md "The Shell's frame for a Page band"), read strictly on every Region: a
     * frame stated where nobody reads it, or one that cannot be read, is said in the Region's place.
     */
    let bandFrame: PhiCmsPageBandFrame | null;
    try {
      bandFrame = resolvePhiCmsRegionBandFrame(regionKey, region.config, shellRegions);
    } catch (bandFrameFailure) {
      return renderCmsDiagnostic({
        code: resolvePhiRenderFailureCode(bandFrameFailure),
        kind: "layout",
        type: regionKey,
        detail: bandFrameFailure instanceof Error ? bandFrameFailure.message : String(bandFrameFailure),
      }, root ? readPhiRuntimeTreeRenderMode(root.config) : "live", bandFrameFailure);
    }
    const signalScope: Extract<PhiSignalScope, "area" | "page"> =
      isPhiCmsPageOwnedRegion(regionKey) ? "page" : "area";
    const signalRuntime: PhiRenderableBlockRuntime = {
      siteKey: runtime.site.key,
      publicUrl: runtime.site.publicUrl ?? null,
      defaultLang: runtime.locale.current,
      area: runtime.area,
      pageKey: runtime.page?.path ?? null,
      regionKey,
    };
    const renderedRoot = root
      ? wrapPhiRenderedSlotChild(renderLayoutNode(root, {
          runtime,
          tree: filteredTree,
          regionConfig: region.config,
          signalScope,
          signalRuntime,
          layoutPluginsByType,
          runtimeRegistry: registry,
          signalParticipants,
          features,
          featureFailures,
          recordFields,
          links,
        }), {
          kind: "layout",
          blockId: root.id,
          config: root.config as Partial<PhiRenderableBlock> | null | undefined,
          key: `root-layout-${root.id}`,
          typeKey: root.widgetType,
          moduleId: registry.ownerModuleIdByLayoutType.get(resolveLayoutRegistryType(root.widgetType)) ?? null,
          signalScope,
          signalRuntime,
          signalParticipant:
            signalParticipants.has(createPhiSignalAddress("cms", root.id)) ||
            layoutPluginsByType.get(resolveLayoutRegistryType(root.widgetType))?.runtimeSignals != null,
        })
      : null;

    return (
      <PhiCmsRegionContainer
        key={`region-${region.id}`}
        className={regionClassName}
        regionKey={regionKey}
        landmarkLabel={regionKey === "sider_left" || regionKey === "sider_right" ? siderLandmarkLabels[regionKey] : undefined}
        regionType={region.regionType}
        config={region.config}
        pageScope={resolvePhiCmsRegionPageScope(
          readPhiCmsRegionPageScope(regionKey, region.config),
          links,
          runtime.site.availableLocales.map((option) => option.code),
        )}
        shellTheme={runtime.site.theme?.shell}
        previewMode={root?.config.renderMode === "preview"}
        collapseBarBrand={collapseBarBrands.brands[regionKey]}
        rootPaintsGround={phiCmsRegionRootLayoutPaintsGround(root?.config)}
        bandFrame={bandFrame}
        rootQueriesRoom={root != null && resolvePhiSlotChildSizingForConfig(
          "layout",
          undefined,
          root.config as Partial<PhiRenderableBlock>,
        ).queriesRoom}
        runtime={runtime}
        signalParticipant={signalParticipants.has(createPhiSignalAddress("region", regionKey))}
      >
        {renderedRoot}
      </PhiCmsRegionContainer>
    );
  });

  if (renderedRegions.length === 1) {
    return renderedRegions[0];
  }

  return (
    <PhiFlexVerticalLayout
      gap={stackGap}
      /*
       * The one Layout in the tree with no slot child frame above it, so it states its own fill.
       *
       * It stacks one Region under the next, and it is reached only when this renderer is asked for
       * more than one Region at once -- every caller in the repo names a single `regionTypes` entry,
       * so it is the package export (cms.ts) calling without a filter that gets here. Two Regions of
       * the same kind are not what this is: a Region is filled by one preset.
       *
       * Built here rather than authored, so there is no frame to carry a size policy for it. It used
       * to hand in `size` and `maxSize`, which the Flex Vertical client reads with nothing -- that
       * client builds its own box and never looks at block geometry. What actually filled it was the
       * `width: 100%; height: 100%` the client wrote unconditionally, and that is gone now.
       */
      style={{ marginInline: 0, width: "100%", height: "100%" }}
      slots={renderedRegions}
    />
  );
}
