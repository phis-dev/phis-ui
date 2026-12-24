"use client";

import { readPhiCmsRefusalMessage } from "../../../helpers/cms-refusal";
import { phiAreaPath } from "../../../helpers/locale";
import { resolvePhiBuilderAreaAsCmsArea, resolvePhiBuilderAreaMask } from "../../../constants/cms-areas";
import { PhiCmsFlags, PhiCmsStatus } from "../../../constants/phi-cms";
import { PHI_PAGE_SHARE_IMAGE_CONFIG_KEY } from "../../../types/link-preview";
import type {
  PhiCmsContentWidgetNode,
  PhiCmsLayoutNode,
  PhiCmsLayoutRenderNode,
  PhiCmsOverlayNode,
  PhiCmsTreeControllerSettings,
} from "../../../types/cms";
import { readPhiCmsInstanceId, type PhiCmsInstanceId } from "../../../types/cms-instance-id";
import type { PhiDeveloperBuilderArea, PhiDeveloperBuilderRegionDraft, PhiDeveloperBuilderWorkspaceState } from "./developer-workspace-types";
import {
  getPhiBuilderPageDraftKey,
  getPhiBuilderRegionDraftKey,
  PHI_BUILDER_PAGE_REGION_KEYS,
  PHI_BUILDER_SHELL_REGION_KEYS,
} from "./region-keys";
import { getPhiBuilderDefaultRegionDraft } from "./region-defaults";
import { serializePhiDeveloperBuilderRegionConfig } from "./region-hydration";
import { stripPhiResolvedAssetProjections } from "../../../components/media/image-presentation";
import { resolvePhiBuilderCmsStoragePath } from "../../../helpers/cms-paths";
import type { PhiCmsWidgetContentBinding } from "../../../types/cms-plugins";
import {
  isPhiCmsWidgetAssetWithoutOwnValue,
  resolvePhiCmsWidgetContentBindingForConfig,
} from "../../../helpers/cms-content-binding";
import { resolvePhiCmsRegionType } from "../../../helpers/cms-region-keys";
import type { PhiRuntimeModuleDefinition, PhiRuntimeModuleId } from "../../../types";
import type { PhiAccessViewer } from "../../../types/access";
import { resolvePhiBuilderShellPreviewPage, type PhiBuilderOfferedCatalogState } from "./offered-page-catalog";
import {
  resolvePhiAuthUiProviderModuleId,
  resolvePhiDeclaredMediaSpaces,
  resolvePhiDeclaredSeeds,
  isPhiRuntimeModuleSelectable,
  resolvePhiDeclaredThreadKinds,
  resolvePhiRuntimeModuleIdsForArea,
} from "../../../plugins/runtime-modules/settings";
import { createPhiBuilderDraftAllocationKey } from "./draft-allocation-key";
import {
  clearPhiBuilderDraftAllocation,
  storePhiBuilderDraftAllocation,
  commitPhiDeveloperBuilderAreaConfig,
  readPhiBuilderEffectiveAreaRootRoute,
  readPhiBuilderEffectiveAreaMeta,
  readPhiBuilderContentVersionId,
  storePhiBuilderContentVersions,
} from "./developer-workspace-store";
import type { PhiDeveloperBuilderDraftAllocation } from "./developer-workspace-types";
import {
  resolvePhiBuilderActivePageCatalog,
  resolvePhiBuilderPageDefaultFlags,
  resolvePhiBuilderPagePresetSource,
  type PhiPresetPageNode,
} from "../../../helpers/cms-page-catalog";
import type { PhiCmsPresetIdentity, PhiCmsPresetSource } from "../../../types/cms-module-descriptors";
import { isPhiRuntimeModuleId } from "../../../constants/module-identity";
import { createPhiResponseReader, requirePhiField } from "../../../components/widgets/config/strict-config-reader";
import type { PhiBuilderPluginMeta, PhiBuilderWidgetMeta } from "../../../types/builder";
import {
  PHI_AREA_CONFIG_MODULES_NAMESPACE,
  PHI_AREA_CONFIG_SHELL_NAMESPACE,
  PHI_AREA_PUBLIC_ROUTE_PATHS_KEY,
  PHI_AREA_ROOT_ROUTE_KEY,
  PHI_AREA_META_KEY,
  normalizePhiAreaPublicRoutePaths,
} from "../../../helpers/cms-area-config";

type CmsDraftWriteState = PhiDeveloperBuilderDraftAllocation;

type CmsPageWritePayload = {
  area: string;
  path: string;
  sourcePreset: PhiCmsPresetSource | null;
  draft?: CmsDraftWriteState;
  pageMeta?: {
    title?: string | null;
    description?: string | null;
  };
  page?: {
    status?: number;
    flags?: number;
    visibilityMask?: number;
    heroRootLayoutNodeId?: PhiCmsInstanceId | null;
    headerBottomRootLayoutNodeId?: PhiCmsInstanceId | null;
    siderRightRootLayoutNodeId?: PhiCmsInstanceId | null;
    contentRootLayoutNodeId?: PhiCmsInstanceId | null;
    footerTopRootLayoutNodeId?: PhiCmsInstanceId | null;
    drawerRightRootLayoutNodeId?: PhiCmsInstanceId | null;
    layoutConfig?: Record<string, unknown>;
  };
  overlays: PhiCmsOverlayNode[];
  layoutNodes: PhiCmsLayoutNode[];
  contentWidgets: Array<Omit<PhiCmsContentWidgetNode, "resolvedContent"> & {
    contentBinding?: PhiCmsWidgetContentBinding | null;
  }>;
  controllerSettings: PhiCmsTreeControllerSettings;
};

type CmsAreaPresetWritePayload = {
  area: string;
  sourcePreset: PhiCmsPresetSource;
  draft?: CmsDraftWriteState;
  preset?: {
    status?: number;
    flags?: number;
    visibilityMask?: number;
    config?: Record<string, unknown>;
  };
  regions: Array<{
    regionType: number;
    rootLayoutNodeId: PhiCmsInstanceId;
    status?: number;
    flags?: number;
    visibilityMask?: number;
    sortOrder?: number;
    config?: Record<string, unknown>;
  }>;
  overlays: PhiCmsOverlayNode[];
  layoutNodes: PhiCmsLayoutNode[];
  contentWidgets: Array<Omit<PhiCmsContentWidgetNode, "resolvedContent"> & {
    contentBinding?: PhiCmsWidgetContentBinding | null;
  }>;
  controllerSettings: PhiCmsTreeControllerSettings;
};

/** The Module selection is stored apart from the structure, so its write names no shell identity. */
type CmsAreaModulesWritePayload = {
  area: string;
  draft?: Pick<CmsDraftWriteState, "revisionId" | "version" | "nextNodeSequence">;
  config: Record<string, unknown>;
};

export type SerializedRoot = {
  rootLayoutNodeId: PhiCmsInstanceId;
  layoutNodes: PhiCmsLayoutNode[];
  contentWidgets: Array<Omit<PhiCmsContentWidgetNode, "resolvedContent"> & {
    contentBinding?: PhiCmsWidgetContentBinding | null;
  }>;
};

export type PhiDeveloperBuilderWorkspaceKind = "structure" | "pages";

/**
 * A save Core refused with 409: a Draft written past, or a structure saved under a shell identity while
 * the Area stores its structure under another. The second is what `PhiBuilderAreaStructureTakenError`
 * names, so the Builder can offer to clear the stored structure first.
 */
class CmsDraftConflictError extends Error {}

/**
 * A structure save under the Area's effective shell while the Area stores its one structure under
 * another shell's identity -- the base shell's, typically, saved before a Module that brings its own was
 * switched on. Core keeps one structure per Area and refuses the save (409); the stored one has to be
 * cleared first ("Clear Area" in Revisions), and the Module selection survives that.
 */
export class PhiBuilderAreaStructureTakenError extends Error {
  constructor(
    readonly area: PhiDeveloperBuilderArea,
    readonly storedSource: PhiCmsPresetIdentity,
  ) {
    super(
      `Area "${area}" stores its structure for the shell of ${storedSource.ownerModuleId}. ` +
      "Clear the Area's stored structure in Revisions first; its Module selection stays.",
    );
    this.name = "PhiBuilderAreaStructureTakenError";
  }
}

/**
 * Creating a Page at a path a Page already holds. The server wrote nothing; the Builder opens the Page
 * that is there instead of the blank one it meant to create.
 */
export class PhiBuilderPageExistsError extends Error {
  constructor(
    readonly path: string,
    readonly reference: string,
    readonly tombstoned: boolean,
  ) {
    super("A Page already exists at this path.");
    this.name = "PhiBuilderPageExistsError";
  }
}

function assertPersistableAreaRuntimeModuleIds(
  moduleIds: readonly PhiRuntimeModuleId[],
  moduleDefinitions: readonly PhiRuntimeModuleDefinition[],
) {
  const uniqueIds = new Set(moduleIds);
  if (uniqueIds.size !== moduleIds.length) {
    throw new Error("Area runtimeModules must not contain duplicate module ids.");
  }

  const definitionsById = new Map(moduleDefinitions.map((definition) => [definition.moduleId, definition] as const));
  for (const moduleId of moduleIds) {
    const definition = definitionsById.get(moduleId);
    if (!definition) {
      throw new Error(`Runtime module "${moduleId}" is not installed.`);
    }
    if (isPhiRuntimeModuleSelectable(definition)) {
      continue;
    }
    throw new Error(
      `Locked runtime module "${moduleId}" must not be persisted in Area settings.`,
    );
  }
}

function stripTransientConfig(config: Record<string, unknown> | null | undefined) {
  const stableConfig = stripPhiResolvedAssetProjections({ ...(config ?? {}) });
  delete stableConfig.renderMode;
  delete stableConfig.resolvedContent;
  delete stableConfig.preferSource;

  return stableConfig;
}

function readPersistableNodeId(id: unknown) {
  return readPhiCmsInstanceId(id);
}

function collectDraftNodeIds(draft: PhiDeveloperBuilderRegionDraft) {
  const ids: string[] = [];

  const pushId = (value: unknown) => {
    const resolved = readPersistableNodeId(value);
    if (resolved != null) {
      ids.push(resolved);
    }
  };

  const visitLayout = (node: PhiCmsLayoutRenderNode) => {
    pushId(node.id);
    for (const childLayout of node.childLayouts ?? []) {
      visitLayout(childLayout);
    }
    for (const childWidget of node.childWidgets ?? []) {
      pushId(childWidget.id);
    }
  };

  if (draft.rootNode) {
    visitLayout(draft.rootNode);
  }

  return ids;
}

function assertUniqueDraftNodeIds(drafts: PhiDeveloperBuilderRegionDraft[]) {
  const seenIds = new Set<string>();

  for (const draft of drafts) {
    for (const id of collectDraftNodeIds(draft)) {
      if (seenIds.has(id)) {
        throw new Error(`Builder draft contains duplicate node id ${id}.`);
      }

      seenIds.add(id);
    }
  }
}

function buildPhiBuilderWidgetMetaMap(
  pluginMetas: readonly PhiBuilderPluginMeta[],
): ReadonlyMap<string, PhiBuilderWidgetMeta> {
  return new Map(
    pluginMetas
      .filter((meta): meta is PhiBuilderWidgetMeta => meta.kind === "widget")
      .map((meta) => [`${meta.pluginKey}/${meta.typeKey}`, meta]),
  );
}

function resolvePhiCmsWidgetContentBinding(
  widgetMetasByType: ReadonlyMap<string, PhiBuilderWidgetMeta>,
  widgetType: string,
  config: Record<string, unknown> | null | undefined,
) {
  const meta = widgetMetasByType.get(widgetType);
  if (!meta) {
    throw new Error(`Active Canvas module metadata does not provide widget type "${widgetType}".`);
  }
  return resolvePhiCmsWidgetContentBindingForConfig(meta.contentBinding, config);
}

/**
 * Where a widget's content binding comes from.
 *
 * `derive` asks the active Canvas metadata what this widget type binds, which is right for a tree the
 * operator is editing: the answer follows the Widget's current definition rather than what was stored
 * the last time. `carry` keeps whatever the node already holds and asks nothing -- right for a tree
 * nobody is editing, and necessary for one: a Shell preset serialized outside a Canvas has no
 * metadata to ask, and refusing there would mean refusing to store the Shell that already exists.
 */
export type PhiBuilderContentBindingSource = "derive" | "carry";

export function serializePhiBuilderRootDraft(
  draft: PhiDeveloperBuilderRegionDraft,
  widgetMetasByType: ReadonlyMap<string, PhiBuilderWidgetMeta>,
  bindings: PhiBuilderContentBindingSource = "derive",
): SerializedRoot {
  const rootNode = draft.rootNode;
  if (!rootNode) {
    throw new Error("CMS persistence requires a layout root node.");
  }
  const layoutNodes: PhiCmsLayoutNode[] = [];
  const contentWidgets: Array<Omit<PhiCmsContentWidgetNode, "resolvedContent"> & {
    contentBinding?: PhiCmsWidgetContentBinding | null;
  }> = [];

  function serializeWidget(widget: PhiCmsContentWidgetNode, parentLayoutNodeId: PhiCmsInstanceId) {
    const stableWidget = { ...widget };
    delete stableWidget.resolvedContent;
    const config = stripTransientConfig(widget.config);
    const binding = bindings === "derive"
      ? resolvePhiCmsWidgetContentBinding(widgetMetasByType, widget.widgetType, widget.config)
      : null;
    /*
     * An asset Widget in URL mode shows no picture, whatever asset id its config still names: content the
     * Canvas read is told "no image", and without any nothing is stated.
     */
    if (binding && isPhiCmsWidgetAssetWithoutOwnValue(binding, config)) {
      if (readPhiBuilderContentVersionId(widget.id, widget.contentVersionId) == null) {
        delete config[binding.sourceField];
      } else {
        config[binding.sourceField] = null;
      }
    }
    contentWidgets.push({
      ...stableWidget,
      id: widget.id,
      siteId: -1,
      parentLayoutNodeId,
      config,
      ...(bindings === "derive" ? { contentBinding: binding } : {}),
    });
  }

  function serializeLayout(node: PhiCmsLayoutRenderNode, parentLayoutNodeId: PhiCmsInstanceId | null) {
    const inputId = node.id;
    layoutNodes.push({
      id: inputId,
      siteId: -1,
      parentLayoutNodeId,
      widgetType: node.widgetType,
      slotIndex: node.slotIndex,
      sortOrder: node.sortOrder,
      status: node.status,
      flags: node.flags,
      visibilityMask: node.visibilityMask,
      label: node.label,
      config: stripTransientConfig(node.config),
    });

    for (const childLayout of node.childLayouts ?? []) {
      serializeLayout(childLayout, inputId);
    }

    for (const childWidget of node.childWidgets ?? []) {
      serializeWidget(childWidget, inputId);
    }

    return inputId;
  }

  const rootLayoutNodeId = readPersistableNodeId(rootNode.id);
  if (rootLayoutNodeId == null) {
    throw new Error("CMS persistence requires a canonical root instance id.");
  }

  // The root Layout is stored like every Layout below it; only its place in the Region is fixed.
  serializeLayout({
    ...rootNode,
    id: rootLayoutNodeId,
    slotIndex: 0,
    sortOrder: 0,
    label: rootNode.label ?? "Root",
  }, null);

  return {
    rootLayoutNodeId,
    layoutNodes,
    contentWidgets,
  };
}

/** A tree write with each Widget stating the content version the last save left it on. */
function stateSavedContentVersions<TPayload extends CmsPageWritePayload | CmsAreaPresetWritePayload>(
  payload: TPayload,
): TPayload {
  return {
    ...payload,
    contentWidgets: payload.contentWidgets.map((widget) => ({
      ...widget,
      contentVersionId: readPhiBuilderContentVersionId(widget.id, widget.contentVersionId),
    })),
  };
}

/** The content version per Widget id a tree save answers. */
function readPhiSavedContentVersions(body: unknown, source: string) {
  const reader = createPhiResponseReader(body, source);
  return requirePhiField(reader, "contentVersions", "an object", (key) =>
    reader.object(key, (versions) => Object.fromEntries(
      Object.keys(versions.record).map((widgetId) => [
        widgetId,
        requirePhiField(versions, widgetId, "a whole number", versions.integer),
      ]),
    )));
}

async function postCmsDraft(
  path: string,
  payload: CmsPageWritePayload | CmsAreaPresetWritePayload | CmsAreaModulesWritePayload,
  kind: "tree" | "modules" = "tree",
) {
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify("contentWidgets" in payload ? stateSavedContentVersions(payload) : payload),
  });

  const body = (await response.json().catch(() => null)) as
    | {
        error?: string;
        code?: string;
        /** Set beside a coded `error` such as `path_nested`, which is a code rather than a sentence. */
        message?: string;
        page?: { path?: unknown; reference?: unknown; tombstoned?: unknown };
        details?: string[];
        revisionId?: number | null;
        version?: number | null;
        nextNodeSequence?: number | null;
        sourcePreset?: PhiCmsPresetSource | null;
      }
    | null;
  if (!response.ok) {
    if (body?.error === "page_exists" && typeof body.page?.path === "string" && typeof body.page.reference === "string") {
      throw new PhiBuilderPageExistsError(body.page.path, body.page.reference, body.page.tombstoned === true);
    }
    const detail = body?.details?.length ? ` ${body.details.join(" ")}` : "";
    const message = `${body?.message ?? readPhiCmsRefusalMessage(body, "CMS draft save failed.")}${detail}`;
    // A refused address or reference is not a stale Draft, so it must not take the conflict recovery path.
    const contentRefused = body?.error === "path_collision" || body?.error === "path_nested" ||
      body?.code === "cms_reference_missing";
    throw response.status === 409 && !contentRefused ? new CmsDraftConflictError(message) : new Error(message);
  }

  const allocation = readPhiDraftAllocation(body, "The CMS draft save", kind);
  if (kind === "tree") {
    storePhiBuilderContentVersions(readPhiSavedContentVersions(body, "The CMS draft save"));
  }
  return allocation;
}

/**
 * What a Draft save or read answers about the Draft it now stands on: its revision, version and node
 * sequence, all positive, and the preset it came from -- stated as `null` when it came from none, never
 * left out. Read field by field; each was checked before and then cast, and the preset source was not
 * checked at all.
 */
function readPhiDraftAllocation(body: unknown, source: string, kind: "tree" | "modules" = "tree") {
  const reader = createPhiResponseReader(body, source);
  const positive = (key: string) => {
    const value = requirePhiField(reader, key, "a positive whole number", reader.integer);
    return value >= 1 ? value : reader.fail(key, "a positive whole number");
  };
  // A Module selection stands on no preset, and its answers say none.
  if (kind === "modules") {
    return {
      revisionId: positive("revisionId"),
      version: positive("version"),
      nextNodeSequence: positive("nextNodeSequence"),
      sourcePreset: null,
    };
  }
  if (!Object.prototype.hasOwnProperty.call(reader.record, "sourcePreset")) {
    reader.fail("sourcePreset", "a preset source or null");
  }
  const sourcePreset: PhiCmsPresetSource | null = reader.object("sourcePreset", (preset) => ({
    ownerModuleId: requirePhiField(preset, "ownerModuleId", "a Module id", (key) =>
      preset.value(key, "a Module id", (value) => (isPhiRuntimeModuleId(value) ? value : undefined))),
    presetKey: requirePhiField(preset, "presetKey", "a text", preset.string),
    sourcePresetVersion: requirePhiField(preset, "sourcePresetVersion", "a whole number", preset.integer),
  })) ?? null;
  return {
    revisionId: positive("revisionId"),
    version: positive("version"),
    nextNodeSequence: positive("nextNodeSequence"),
    sourcePreset,
  };
}

async function postCmsAction(path: string, payload: Record<string, unknown>) {
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => null)) as
    | { error?: string; code?: string; details?: string[]; revisionId?: number | null }
    | null;
  if (!response.ok) {
    const detail = body?.details?.length ? ` ${body.details.join(" ")}` : "";
    throw new Error(`${readPhiCmsRefusalMessage(body, "CMS action failed.")}${detail}`);
  }

  return {
    revisionId: Number.isInteger(body?.revisionId) ? (body?.revisionId as number) : null,
  };
}

/** A text of the draft that somebody else changed since it was last published, as Core names it. */
export type PhiBuilderTextByOthers = {
  contentId: number;
  instanceId: string;
  versionId: number;
  storage: "text" | "html" | "markdown" | "asset";
  /** The words as written; an asset's id for an image, `null` for no image. */
  preview: string | null;
  writtenBy: { name: string | null; email: string | null } | null;
  writtenAt: string;
};

/** Publish all of them, publish without them (they stay drafts), or publish nothing. */
export type PhiBuilderTextsByOthersAnswer = "all" | "without" | "cancel";

export type PhiBuilderAskTextsByOthers = (
  texts: readonly PhiBuilderTextByOthers[],
) => Promise<PhiBuilderTextsByOthersAnswer>;

/** How many texts went live with a publish, and how many withdrawn ones stayed off the Site. */
export type PhiBuilderPublishedTexts = { contents: number; withdrawn: number };

function readPhiBuilderTextsByOthers(body: unknown, source: string): PhiBuilderTextByOthers[] {
  const reader = createPhiResponseReader(body, source);
  return requirePhiField(reader, "texts", "a list", (key) =>
    reader.list(key, (text) => ({
      contentId: requirePhiField(text, "contentId", "a whole number", text.integer),
      instanceId: requirePhiField(text, "instanceId", "a text", text.string),
      versionId: requirePhiField(text, "versionId", "a whole number", text.integer),
      storage: requirePhiField(text, "storage", "text, html, markdown or asset",
        (name) => text.oneOf(name, ["text", "html", "markdown", "asset"])),
      preview: text.string("preview") ?? null,
      writtenBy: text.object("writtenBy", (person) => ({
        name: person.string("name") ?? null,
        email: person.string("email") ?? null,
      })) ?? null,
      writtenAt: requirePhiField(text, "writtenAt", "a text", text.string),
    })));
}

function readPhiPublishedTexts(body: unknown, source: string): PhiBuilderPublishedTexts {
  const reader = createPhiResponseReader(body, source);
  const count = (key: string) =>
    requirePhiField(reader, key, "a list", (name) => reader.list(name, (entry) => entry.record)).length;
  return { contents: count("contents"), withdrawn: count("withdrawnContents") };
}

/**
 * Publishes a Page or Shell revision with its texts (phis-server CONTENT.md, Publishing with texts).
 *
 * Where others changed texts, Core refuses and lists them; the publish is sent again with what was
 * decided. Somebody writing in between makes the next answer list the new versions, so the question is
 * asked again. Null where the answer was to publish nothing.
 */
async function publishPhiBuilderTreeWithTexts(
  path: string,
  address: Record<string, unknown>,
  ask: PhiBuilderAskTextsByOthers,
): Promise<PhiBuilderPublishedTexts | null> {
  let confirmedVersionIds: number[] = [];
  let withheldContentIds: number[] = [];
  for (;;) {
    const response = await fetch(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({ ...address, texts: "current", confirmedVersionIds, withheldContentIds }),
    });
    const body = (await response.json().catch(() => null)) as
      | { error?: string; code?: string; details?: string[] }
      | null;
    if (response.ok) {
      return readPhiPublishedTexts(body, "The CMS publish");
    }
    if (response.status === 409 && body?.code === "texts_by_others") {
      const texts = readPhiBuilderTextsByOthers(body, "The CMS publish refusal");
      const answer = await ask(texts);
      if (answer === "cancel") {
        return null;
      }
      if (answer === "all") {
        confirmedVersionIds = [...confirmedVersionIds, ...texts.map((text) => text.versionId)];
      } else {
        withheldContentIds = [...withheldContentIds, ...texts.map((text) => text.contentId)];
      }
      continue;
    }
    // A text left out is no longer one that may be: it changed meanwhile, so everything is asked anew.
    if (body?.code === "withheld_text_not_allowed" && withheldContentIds.length > 0) {
      confirmedVersionIds = [];
      withheldContentIds = [];
      continue;
    }
    const detail = body?.details?.length ? ` ${body.details.join(" ")}` : "";
    throw new Error(`${readPhiCmsRefusalMessage(body, "CMS action failed.")}${detail}`);
  }
}

async function getCmsDraft(path: string, payload: Record<string, unknown>, kind: "tree" | "modules" = "tree") {
  const url = new URL(path, typeof window !== "undefined" ? window.location.origin : "http://localhost");
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === "string" && value.trim().length > 0) {
      url.searchParams.set(key, value);
    }
  }
  // Only what the Draft stands on is read here; a Page or shell tree can be hundreds of KB.
  if (kind === "tree") {
    url.searchParams.set("fields", "head");
  }

  const response = await fetch(url.toString(), {
    method: "GET",
  });

  const body = (await response.json().catch(() => null)) as
    | { error?: string; details?: string[]; revisionId?: unknown }
    | null;
  if (!response.ok) {
    const detail = body?.details?.length ? ` ${body.details.join(" ")}` : "";
    throw new Error(`${body?.error ?? "CMS draft read failed."}${detail}`);
  }

  // No open draft, which is the normal state of most targets.
  return body?.revisionId === null ? null : readPhiDraftAllocation(body, "The CMS draft read", kind);
}

/**
 * The href a preview opens, with no locale in it.
 *
 * A staff Area carries no locale prefix at all. The Public Area does, and the Site proxy is what puts
 * it there: a path arriving without one is redirected to the locale it resolves for this request --
 * the viewer's own choice first, then the cookie, then Accept-Language, then the Site default. Naming
 * a locale here could only be a second opinion on that question, and it was the wrong one: it read the
 * Builder's own path, which is `/builder/...` and has no locale segment to find, and fell back to a
 * hardcoded "en" on every Site.
 */
function buildPhiBuilderPreviewPath(area: PhiDeveloperBuilderArea, storagePath: string) {
  return area === "public" ? storagePath || "/" : phiAreaPath(area, storagePath);
}

/** Where the live Page is, with the revision to preview when one is named. */
function buildPhiBuilderLivePreviewHref(
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  pages: readonly PhiPresetPageNode[],
  workspaceKind: PhiDeveloperBuilderWorkspaceKind,
  revisionId: number,
) {
  return buildPhiBuilderLiveHref(area, pageKey, pages, workspaceKind, revisionId);
}

export function buildPhiBuilderLiveHref(
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  pages: readonly PhiPresetPageNode[],
  workspaceKind: PhiDeveloperBuilderWorkspaceKind,
  revisionId?: number,
) {
  void workspaceKind;
  const storagePath = resolvePhiBuilderCmsStoragePath(area, pageKey, pages);
  const href = buildPhiBuilderPreviewPath(area, storagePath);
  const url = new URL(href, typeof window !== "undefined" ? window.location.origin : "http://localhost");
  if (revisionId != null) {
    url.searchParams.set("revision", String(revisionId));
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

function storePhiDeveloperBuilderDraftAllocation(
  allocationKey: string,
  saved: CmsDraftWriteState,
) {
  storePhiBuilderDraftAllocation(allocationKey, saved);
}

export function clearPhiDeveloperBuilderDraftAllocation(input: {
  area: PhiDeveloperBuilderArea;
  pageKey: string;
  workspaceKind: PhiDeveloperBuilderWorkspaceKind;
}) {
  const allocationKey = createPhiBuilderDraftAllocationKey(
    input.area,
    input.pageKey,
    input.workspaceKind === "pages" ? "page" : "area",
  );
  clearPhiBuilderDraftAllocation(allocationKey);
}

export async function getPhiDeveloperBuilderDraftAllocation(input: {
  area: PhiDeveloperBuilderArea;
  pageKey: string;
  pages: readonly PhiPresetPageNode[];
  workspaceKind: PhiDeveloperBuilderWorkspaceKind;
  areaPresetSource: PhiCmsPresetSource | null;
}) {
  const cmsArea = resolvePhiBuilderAreaAsCmsArea(input.area);
  const draft =
    input.workspaceKind === "structure"
      ? await getCmsDraft("/api/site/cms/area/draft", {
          area: cmsArea,
          ownerModuleId: input.areaPresetSource?.ownerModuleId,
          presetKey: input.areaPresetSource?.presetKey,
        })
      : await getCmsDraft("/api/site/cms/page/draft", {
          area: cmsArea,
          ...resolvePhiBuilderPageDraftAddress(input.area, input.pageKey, input.pages),
        });
  if (!draft) {
    return null;
  }

  const allocationKey = createPhiBuilderDraftAllocationKey(
    input.area,
    input.pageKey,
    input.workspaceKind === "pages" ? "page" : "area",
  );
  storePhiDeveloperBuilderDraftAllocation(allocationKey, draft);
  return draft;
}

/**
 * How a Page's draft is addressed: a Module Page by its preset identity, which survives a changed
 * path, a Site Page by its storage path.
 */
export function resolvePhiBuilderPageDraftAddress(
  area: PhiDeveloperBuilderArea,
  pageKey: string,
  pages: readonly PhiPresetPageNode[],
): { ownerModuleId: string; presetKey: string } | { path: string } {
  const source = resolvePhiBuilderPagePresetSource(pageKey, pages);
  return source
    ? { ownerModuleId: source.ownerModuleId, presetKey: source.presetKey }
    : { path: resolvePhiBuilderCmsStoragePath(area, pageKey, pages) };
}

/** The Area's open Module draft, if the Builder does not already have it cached. */
export async function getPhiDeveloperBuilderModulesDraftAllocation(input: {
  area: PhiDeveloperBuilderArea;
}) {
  const cmsArea = resolvePhiBuilderAreaAsCmsArea(input.area);
  const draft = await getCmsDraft("/api/site/cms/area/modules/draft", { area: cmsArea }, "modules");
  if (!draft) {
    return null;
  }

  const allocationKey = createPhiBuilderDraftAllocationKey(input.area, input.area, "modules");
  storePhiDeveloperBuilderDraftAllocation(allocationKey, draft);
  return draft;
}

/** One Area's entry of the Module drafts read: its open Draft and what stands submitted, `null` where none. */
export type PhiBuilderModulesDraftEntry = {
  area: PhiDeveloperBuilderArea;
  draft: CmsDraftWriteState | null;
  submittedRevisionId: number | null;
};

/** Where the Module drafts of several Areas are read, in one request. */
export function buildPhiBuilderModulesDraftsUrl(areas: readonly PhiDeveloperBuilderArea[]) {
  return `/api/site/cms/area/modules/draft?${new URLSearchParams({
    areas: areas.map(resolvePhiBuilderAreaAsCmsArea).join(","),
  }).toString()}`;
}

/** The Module drafts of the named Areas; an Area the answer leaves out is an error, never "no draft". */
export async function readPhiBuilderModulesDrafts(
  areas: readonly PhiDeveloperBuilderArea[],
): Promise<PhiBuilderModulesDraftEntry[]> {
  const response = await fetch(buildPhiBuilderModulesDraftsUrl(areas), { method: "GET", cache: "no-store" });
  const body = (await response.json().catch(() => null)) as { error?: string; details?: string[] } | null;
  if (!response.ok) {
    const detail = body?.details?.length ? ` ${body.details.join(" ")}` : "";
    throw new Error(`${body?.error ?? "CMS draft read failed."}${detail}`);
  }

  const source = "The Module drafts read";
  const reader = createPhiResponseReader(body, source);
  const entries = requirePhiField(reader, "areas", "a list", (key) => reader.list(key, (entry) => {
    const revisionId = entry.record.revisionId;
    const submission = entry.record.submission;
    return {
      area: requirePhiField(entry, "area", "a text", entry.string),
      draft: revisionId === null ? null : readPhiDraftAllocation(entry.record, source, "modules"),
      submittedRevisionId: submission === null
        ? null
        : requirePhiField(entry, "submission", "a submission or null", (name) =>
          entry.object(name, (standing) =>
            requirePhiField(standing, "revisionId", "a whole number", standing.integer))),
    };
  }));
  return areas.map((area) => {
    const entry = entries.find((candidate) => candidate.area === resolvePhiBuilderAreaAsCmsArea(area));
    return entry
      ? { ...entry, area }
      : reader.fail("areas", `an entry for "${area}"`);
  });
}

/** The open Module drafts of the named Areas, kept as their allocations for a later write. */
export async function getPhiDeveloperBuilderModulesServerDrafts(areas: readonly PhiDeveloperBuilderArea[]) {
  if (areas.length === 0) return [];
  return (await readPhiBuilderModulesDrafts(areas)).flatMap(({ area, draft }) => {
    if (!draft) return [];
    storePhiDeveloperBuilderDraftAllocation(createPhiBuilderDraftAllocationKey(area, area, "modules"), draft);
    return [{ area, revisionId: draft.revisionId }];
  });
}

function clearPhiDeveloperBuilderModulesDraftAllocation(area: PhiDeveloperBuilderArea) {
  const allocationKey = createPhiBuilderDraftAllocationKey(area, area, "modules");
  clearPhiBuilderDraftAllocation(allocationKey);
}

/**
 * What a tree tells its Controllers, as it arrived with the workspace. The Builder edits none of it but
 * every save states the tree whole, so a scope whose settings never arrived is not saved at all: sending
 * none would erase what the stored tree or the Module's preset said.
 */
function requirePhiBuilderControllerSettings(
  settingsByKey: Record<string, PhiCmsTreeControllerSettings>,
  key: string,
  label: string,
): PhiCmsTreeControllerSettings {
  const settings = settingsByKey[key];
  if (!settings) {
    throw new Error(`${label} cannot be saved before its Controller settings have loaded.`);
  }
  return settings;
}

/**
 * Saves an Area's Module selection, apart from its structure.
 *
 * The selection has revisions of its own (a Modules revision of the Area), so this writes only
 * `config.modules` and never touches the structure: an Area that never stored a structure keeps running
 * on its code-owned shell, and the next shell preset still reaches it. Which shell that is follows from
 * the selection -- a Module that brings its own shell applies once it is active here.
 */
export async function savePhiDeveloperBuilderModulesDraft(
  state: Pick<
    PhiDeveloperBuilderWorkspaceState,
    "draftAllocations" | "runtimeModuleDefinitions" | "runtimeModuleIdsByArea"
    | "publicRoutePaths" | "publicRouteClaims"
  >,
  options: {
    scope: { area: PhiDeveloperBuilderArea };
  },
): Promise<{ revisionId: number; version: number; nextNodeSequence: number }> {
  const area = options.scope.area;
  const cmsArea = resolvePhiBuilderAreaAsCmsArea(area);

  const optionalRuntimeModuleIds = resolvePhiRuntimeModuleIdsForArea(
    area,
    state.runtimeModuleIdsByArea?.[area] ?? null,
    state.runtimeModuleDefinitions,
  );
  assertPersistableAreaRuntimeModuleIds(optionalRuntimeModuleIds, state.runtimeModuleDefinitions);

  const allocationKey = createPhiBuilderDraftAllocationKey(area, area, "modules");
  const draftAllocation =
    state.draftAllocations[allocationKey] ??
    (await getPhiDeveloperBuilderModulesDraftAllocation({ area }));

  const payload: CmsAreaModulesWritePayload = {
    area: cmsArea,
    ...(draftAllocation
      ? {
          draft: {
            revisionId: draftAllocation.revisionId,
            version: draftAllocation.version,
            nextNodeSequence: draftAllocation.nextNodeSequence,
          },
        }
      : {}),
    config: {
      // The Module namespace, and only it: `config.shell` belongs to the structure draft, and this
      // route rejects a payload that carries it.
      [PHI_AREA_CONFIG_MODULES_NAMESPACE]: {
        runtimeModules: optionalRuntimeModuleIds satisfies readonly PhiRuntimeModuleId[],
        authUiProviderModuleId: resolvePhiAuthUiProviderModuleId(
          optionalRuntimeModuleIds,
          state.runtimeModuleDefinitions,
        ),
        // Derived from the selection, never authored: the control plane holds no Module metadata, so
        // the Area preset is what carries which Spaces its Modules need and what may go in them.
        mediaSpaces: resolvePhiDeclaredMediaSpaces(
          optionalRuntimeModuleIds,
          state.runtimeModuleDefinitions,
        ),
        // The same derivation for conversations: which kinds a Site offers is the union of what its
        // Modules need, and the control plane -- which holds no Module metadata -- reads it from here.
        threadKinds: resolvePhiDeclaredThreadKinds(
          optionalRuntimeModuleIds,
          state.runtimeModuleDefinitions,
        ),
        // Derived like the two above and read from the same place, but not a union: these are rows the
        // Modules need written once, kept apart by the Module that asked, because a group records who
        // that was and a queue names its group by a key only its own declaration gives meaning to.
        seed: resolvePhiDeclaredSeeds(
          optionalRuntimeModuleIds,
          state.runtimeModuleDefinitions,
        ),
        /*
         * Authored, unlike everything above it: the answer somebody gave when a Module was enabled and
         * the address it wanted was taken. Public only -- everywhere else a route lives under its
         * package and has nothing to contest -- and written even when empty, so clearing the last
         * assignment is a change the Area records rather than a value that lingers.
         */
        ...(area === "public"
          ? {
            [PHI_AREA_PUBLIC_ROUTE_PATHS_KEY]: normalizePhiAreaPublicRoutePaths(
              /*
               * Only for routes this build can name. An answer about a route that left with its
               * package is not something this save can stand behind, and it goes the same way the
               * Module id itself goes -- out, visibly, with the Area revision remembering it.
               */
              (state.publicRoutePaths ?? []).filter((assignment) =>
                (state.publicRouteClaims ?? []).some((claim) =>
                  claim.ownerModuleId === assignment.ownerModuleId &&
                  claim.presetKey === assignment.presetKey)),
            ),
          }
          : {}),
      },
    },
  };

  const result = await postCmsDraft("/api/site/cms/area/modules", payload, "modules");

  storePhiDeveloperBuilderDraftAllocation(allocationKey, result);
  return { revisionId: result.revisionId, version: result.version, nextNodeSequence: result.nextNodeSequence };
}

/** Publishes a Module draft as the server holds it: for an Area whose selection this client has not edited. */
export async function publishPhiDeveloperBuilderModulesServerDraft(
  area: PhiDeveloperBuilderArea,
  revisionId: number,
) {
  await postCmsAction("/api/site/cms/area/modules/publish", {
    area: resolvePhiBuilderAreaAsCmsArea(area),
    revisionId,
  });
  clearPhiDeveloperBuilderModulesDraftAllocation(area);
}

/** Publishes the Area's Module selection. Its structure draft, if one is open, is left exactly as it is. */
export async function publishPhiDeveloperBuilderModulesDraft(
  state: Pick<
    PhiDeveloperBuilderWorkspaceState,
    "draftAllocations" | "runtimeModuleDefinitions" | "runtimeModuleIdsByArea"
    | "publicRoutePaths" | "publicRouteClaims"
  >,
  options: {
    scope: { area: PhiDeveloperBuilderArea };
  },
) {
  const area = options.scope.area;
  const saved = await savePhiDeveloperBuilderModulesDraft(state, options);
  if (!Number.isInteger(saved.revisionId) || saved.revisionId <= 0) {
    throw new Error("Module draft save did not return a revision.");
  }

  await postCmsAction("/api/site/cms/area/modules/publish", {
    area: resolvePhiBuilderAreaAsCmsArea(area),
    revisionId: saved.revisionId,
  });

  clearPhiDeveloperBuilderModulesDraftAllocation(area);

  return saved;
}

/**
 * Serializes an Area's Shell drafts into the shape a write payload carries -- regions, layout nodes,
 * content widgets. Nothing here touches `preset.config`: `config.modules` belongs to the Module
 * selection, and `config.shell` -- the Shell's own statements about itself -- is not part of the
 * region drafts this serializes.
 *
 * Returns null when nothing is loaded for the Area at all, which is not an error -- there is simply
 * nothing to save here. A partial load, though, is refused: saving fewer than all Shell regions would
 * read as deleting the ones that were never fetched.
 */
function buildAreaStructureWritePayload(
  area: PhiDeveloperBuilderArea,
  regionDrafts: Record<string, PhiDeveloperBuilderRegionDraft>,
  widgetMetasByType: ReadonlyMap<string, PhiBuilderWidgetMeta>,
  bindings: PhiBuilderContentBindingSource = "derive",
) {
  const areaMask = resolvePhiBuilderAreaMask(area);
  const allAreaDrafts = PHI_BUILDER_SHELL_REGION_KEYS
    .map((regionKey) => [regionKey, regionDrafts[getPhiBuilderRegionDraftKey(area, regionKey)] ?? null] as const)
    .filter((entry): entry is [typeof PHI_BUILDER_SHELL_REGION_KEYS[number], PhiDeveloperBuilderRegionDraft] => entry[1] != null);
  if (allAreaDrafts.length === 0) {
    return null;
  }
  if (allAreaDrafts.length !== PHI_BUILDER_SHELL_REGION_KEYS.length) {
    throw new Error("Area preset save needs all area region drafts loaded to avoid deleting unchanged shell regions.");
  }
  const areaDraftEntries = allAreaDrafts.filter(
    (entry): entry is [typeof PHI_BUILDER_SHELL_REGION_KEYS[number], PhiDeveloperBuilderRegionDraft] => entry[1].rootNode != null,
  );

  const layoutNodes: PhiCmsLayoutNode[] = [];
  const contentWidgets: Array<Omit<PhiCmsContentWidgetNode, "resolvedContent"> & {
    contentBinding?: PhiCmsWidgetContentBinding | null;
  }> = [];
  assertUniqueDraftNodeIds(areaDraftEntries.map(([, draft]) => draft));
  const regions = areaDraftEntries.map(([regionKey, draft], index) => {
    const serializedRegion = serializePhiBuilderRootDraft(draft, widgetMetasByType, bindings);
    layoutNodes.push(...serializedRegion.layoutNodes);
    contentWidgets.push(...serializedRegion.contentWidgets);
    return {
      regionType: resolvePhiCmsRegionType(regionKey),
      rootLayoutNodeId: serializedRegion.rootLayoutNodeId,
      status: 1,
      flags: 0,
      visibilityMask: areaMask,
      sortOrder: index,
      config: serializePhiDeveloperBuilderRegionConfig(regionKey, draft),
    };
  });

  return {
    areaMask,
    regions,
    /*
     * The Shells workspace edits Regions, so a saved Area carries no Overlays -- and, per BUILDER.md,
     * that saved snapshot then replaces the code preset entirely. Anything a Module needs to survive
     * such a save is contributed to the Area instead of declared in the shell it replaces, which is
     * where the Builder's own Inspector, Effects and wiring Overlays live.
     *
     * The empty list is the workspace telling the truth about what it edits, not a shortcut: there is
     * no Overlay authoring yet, so a draft holds none. When there is -- an Overlay built here the way a
     * Form is built in the Form Builder -- this is the line that changes: the draft's own Overlays are
     * written, and Module contributions keep composing beside them, as the id collision check in
     * composePhiCmsActiveAreaOverlayPresets already assumes.
     */
    overlays: [] as PhiCmsOverlayNode[],
    layoutNodes,
    contentWidgets,
  };
}

export async function savePhiDeveloperBuilderDraft(
  state: Pick<
    PhiDeveloperBuilderWorkspaceState,
    "area" | "pageKey" | "pageMetaDrafts" | "deletedPageDrafts" | "draftAllocations" | "modulePresetPagesByArea" | "customPages" | "persistedPageCatalogByArea" | "areaPresetSourcesByArea" | "areaRootRouteDrafts" | "areaRootRoutes" | "areaMetaDrafts" | "areaMeta"
    | "areaControllerSettings" | "pageControllerSettings" | "areaShellsByArea"
  >,
  regionDrafts: Record<string, PhiDeveloperBuilderRegionDraft>,
  workspaceKind: PhiDeveloperBuilderWorkspaceKind,
  options: {
    builderPlugins: readonly PhiBuilderPluginMeta[];
    pathname?: string | null;
    scope?: {
      area: PhiDeveloperBuilderArea;
      pageKey: string;
    };
  },
) {
  const widgetMetasByType = buildPhiBuilderWidgetMetaMap(options.builderPlugins);
  const area = options?.scope?.area ?? state.area;
  const cmsArea = resolvePhiBuilderAreaAsCmsArea(area);
  const pageKey = options?.scope?.pageKey ?? state.pageKey;
  const pages = resolvePhiBuilderActivePageCatalog(
    area,
    state.modulePresetPagesByArea,
    state.customPages,
    state.persistedPageCatalogByArea,
  );
  const areaMask = resolvePhiBuilderAreaMask(area);
  const pagePath = resolvePhiBuilderCmsStoragePath(area, pageKey, pages);
  const currentPagePresetSource = resolvePhiBuilderPagePresetSource(pageKey, pages);
  const currentAreaPresetSource = state.areaPresetSourcesByArea[area] ?? null;
  const pageMetaDraft = state.pageMetaDrafts?.[getPhiBuilderPageDraftKey(area, "page_meta", pageKey)] ?? null;
  // The Page's config beside its Regions: the share picture it holds travels with every save.
  const pageShareImage = pageMetaDraft?.shareImage ? { [PHI_PAGE_SHARE_IMAGE_CONFIG_KEY]: pageMetaDraft.shareImage } : {};
  /*
   * The Page flags travel apart from the rest of the meta draft: the titles become translated
   * messages and this is a column on the row, so the payload splits them even though the dialog
   * asks them together.
   *
   * Writing 0 here is what used to clear a route's `NoIndex` the first time an Operator saved a
   * Page it shipped -- the Page stayed out of the index until somebody opened it in the Builder,
   * and was in it from then on, with nothing said and nothing shown.
   *
   * A draft that never answered the question is not an answer of "yes": the allocator saves Pages by
   * key from a scope the workspace never opened, so the route's own default has to stand in, exactly
   * as it does when the Page is instantiated rather than stored.
   */
  const pageFlags = pageMetaDraft?.index == null
    ? resolvePhiBuilderPageDefaultFlags(pageKey, pages)
    : pageMetaDraft.index === false ? PhiCmsFlags.NoIndex : 0;
  const isDeletedPageDraft = state.deletedPageDrafts?.[getPhiBuilderPageDraftKey(area, "page_delete", pageKey)] === true;
  const allocationKey = createPhiBuilderDraftAllocationKey(
    area,
    pageKey,
    workspaceKind === "pages" ? "page" : "area",
  );
  const draftAllocation =
    state.draftAllocations[allocationKey] ??
    await getPhiDeveloperBuilderDraftAllocation({
      area,
      pageKey,
      pages,
      workspaceKind,
      areaPresetSource: currentAreaPresetSource,
    });
  const pagePresetSource = draftAllocation
    ? draftAllocation.sourcePreset
    : currentPagePresetSource;
  const areaPresetSource = draftAllocation
    ? draftAllocation.sourcePreset
    : currentAreaPresetSource;
  const allPageDraftEntries = PHI_BUILDER_PAGE_REGION_KEYS
    .map((regionKey) => [regionKey, regionDrafts[getPhiBuilderRegionDraftKey(area, regionKey, pageKey)] ?? null] as const)
    .filter((entry): entry is [typeof PHI_BUILDER_PAGE_REGION_KEYS[number], PhiDeveloperBuilderRegionDraft] => entry[1] != null);
  const pageDraftEntries = allPageDraftEntries
    .filter((entry): entry is [typeof PHI_BUILDER_PAGE_REGION_KEYS[number], PhiDeveloperBuilderRegionDraft] => entry[1]?.rootNode != null);
  let savedScopes = 0;
  let revisionId: number | null = null;
  let savedDraftState: CmsDraftWriteState | null = null;

  if (workspaceKind === "pages" && isDeletedPageDraft) {
    const result = await postCmsDraft("/api/site/cms/page", {
      area: cmsArea,
      path: pagePath,
      sourcePreset: pagePresetSource,
      ...(draftAllocation ? { draft: draftAllocation } : {}),
      ...(pageMetaDraft ? { pageMeta: pageMetaDraft } : {}),
      page: {
        status: PhiCmsStatus.Deleted,
        flags: pageFlags,
        visibilityMask: areaMask,
        heroRootLayoutNodeId: null,
        headerBottomRootLayoutNodeId: null,
        siderRightRootLayoutNodeId: null,
        contentRootLayoutNodeId: null,
        footerTopRootLayoutNodeId: null,
        drawerRightRootLayoutNodeId: null,
        layoutConfig: {
          pageRegionConfigs: {},
        },
      },
      overlays: [],
      layoutNodes: [],
      contentWidgets: [],
      // A deleted Page runs nothing, so it tells nothing anything.
      controllerSettings: [],
    });
    storePhiDeveloperBuilderDraftAllocation(allocationKey, result);
    savedDraftState = result;
    revisionId = result.revisionId;
    savedScopes += 1;
  } else if (workspaceKind === "pages" && (pageDraftEntries.length > 0 || pageMetaDraft != null)) {
    const layoutNodes: PhiCmsLayoutNode[] = [];
    const contentWidgets: Array<Omit<PhiCmsContentWidgetNode, "resolvedContent"> & {
      contentBinding?: PhiCmsWidgetContentBinding | null;
    }> = [];
    const pageRootIds: Partial<Record<(typeof PHI_BUILDER_PAGE_REGION_KEYS)[number], PhiCmsInstanceId | null>> = {};
    const pageRegionConfigs = Object.fromEntries(
      allPageDraftEntries.map(([regionKey, draft]) => [
        regionKey,
        serializePhiDeveloperBuilderRegionConfig(regionKey, draft),
      ]),
    ) as Record<string, unknown>;
    assertUniqueDraftNodeIds(pageDraftEntries.map(([, draft]) => draft));

    for (const [regionKey, draft] of pageDraftEntries) {
      const serializedRegion = serializePhiBuilderRootDraft(draft, widgetMetasByType);
      pageRootIds[regionKey] = serializedRegion.rootLayoutNodeId;
      layoutNodes.push(...serializedRegion.layoutNodes);
      contentWidgets.push(...serializedRegion.contentWidgets);
    }
    const result = await postCmsDraft("/api/site/cms/page", {
      area: cmsArea,
      path: pagePath,
      sourcePreset: pagePresetSource,
      ...(draftAllocation ? { draft: draftAllocation } : {}),
      ...(pageMetaDraft ? { pageMeta: pageMetaDraft } : {}),
      page: {
        status: 1,
        flags: pageFlags,
        visibilityMask: areaMask,
        heroRootLayoutNodeId: pageRootIds.hero ?? null,
        headerBottomRootLayoutNodeId: pageRootIds.header_bottom ?? null,
        siderRightRootLayoutNodeId: pageRootIds.sider_right ?? null,
        contentRootLayoutNodeId: pageRootIds.content ?? null,
        footerTopRootLayoutNodeId: pageRootIds.footer_top ?? null,
        drawerRightRootLayoutNodeId: pageRootIds.drawer_right ?? null,
        layoutConfig: {
          pageRegionConfigs,
          ...pageShareImage,
        },
      },
      overlays: [],
      layoutNodes,
      contentWidgets,
      controllerSettings: requirePhiBuilderControllerSettings(
        state.pageControllerSettings,
        getPhiBuilderPageDraftKey(area, "page_meta", pageKey),
        `Page "${pageKey}"`,
      ),
    });
    storePhiDeveloperBuilderDraftAllocation(allocationKey, result);
    savedDraftState = result;
    revisionId = result.revisionId;
    savedScopes += 1;
  }

  if (workspaceKind === "structure") {
    // The effective answer, not only this session's: the structure write states `config.shell` whole,
    // so a save that never touched the root route still has to carry what the Area already said.
    const rootRouteDraft = readPhiBuilderEffectiveAreaRootRoute(state, area);
    const metaDraft = readPhiBuilderEffectiveAreaMeta(state, area);
    const structurePayload = buildAreaStructureWritePayload(area, regionDrafts, widgetMetasByType);
    if (structurePayload) {
      if (!areaPresetSource) {
        throw new Error(`Area "${area}" has no active shell preset source.`);
      }

      const storedSource = state.areaShellsByArea?.[area]?.storedSource ?? null;
      const result = await postCmsDraft("/api/site/cms/area", {
        area: cmsArea,
        sourcePreset: areaPresetSource,
        ...(draftAllocation ? { draft: draftAllocation } : {}),
        preset: {
          status: 1,
          flags: 0,
          visibilityMask: structurePayload.areaMask,
          /*
           * The structure draft owns `config.shell` whole, so it states it whole.
           *
           * The publish merge takes the owned namespace from the draft and nothing else, which means an
           * absent value is a removal rather than an omission. Sending the Area's current root route on
           * every structure save is what keeps a save that never touched it from erasing it -- and
           * sending an empty namespace is how the Builder asks for the default back.
           */
          config: {
            [PHI_AREA_CONFIG_SHELL_NAMESPACE]: {
              ...(rootRouteDraft ? { [PHI_AREA_ROOT_ROUTE_KEY]: rootRouteDraft } : {}),
              ...(metaDraft ? { [PHI_AREA_META_KEY]: metaDraft } : {}),
            },
          },
        },
        regions: structurePayload.regions,
        overlays: structurePayload.overlays,
        layoutNodes: structurePayload.layoutNodes,
        contentWidgets: structurePayload.contentWidgets,
        controllerSettings: requirePhiBuilderControllerSettings(
          state.areaControllerSettings,
          area,
          `Area "${area}"`,
        ),
      }).catch((error: unknown) => {
        /*
         * An Area stores one structure. A 409 while the one it stores stands on another shell is that,
         * and not a Draft written past: the Builder offers to clear the stored one first.
         */
        if (
          error instanceof CmsDraftConflictError &&
          storedSource &&
          (storedSource.ownerModuleId !== areaPresetSource.ownerModuleId ||
            storedSource.presetKey !== areaPresetSource.presetKey)
        ) {
          throw new PhiBuilderAreaStructureTakenError(area, storedSource);
        }
        throw error;
      });
      storePhiDeveloperBuilderDraftAllocation(allocationKey, result);
      /*
       * What the Shell says about itself is now written down, so the workspace stops calling it unsaved.
       *
       * `/pages` reads the stored answer rather than the one being edited -- that is what keeps it from
       * offering a Page the server does not serve -- and the stored answer otherwise only arrives with a
       * fresh server render. The Builder chrome is one layout across both workspaces, so walking from
       * here to `/pages` does not produce one: without this, a root route saved a moment ago reached the
       * Page list only after a reload.
       */
      commitPhiDeveloperBuilderAreaConfig(area, { rootRoute: rootRouteDraft, meta: metaDraft });
      savedDraftState = result;
      revisionId = result.revisionId;
      savedScopes += 1;
    }
  }

  if (savedScopes === 0 || !savedDraftState) {
    throw new Error("No persistable builder draft found for the current area/page.");
  }

  return {
    savedScopes,
    revisionId,
    version: savedDraftState.version,
    nextNodeSequence: savedDraftState.nextNodeSequence,
    previewHref:
      revisionId != null
        ? buildPhiBuilderLivePreviewHref(
            area,
            pageKey,
            pages,
            workspaceKind,
            revisionId,
          )
        : null,
  };
}

export function createPhiDeveloperBuilderInitialPageDrafts(input: {
  area: PhiDeveloperBuilderArea;
  pageKey: string;
  title: string;
}) {
  void input.title;
  const drafts: Record<string, PhiDeveloperBuilderRegionDraft> = {};

  for (const regionKey of PHI_BUILDER_PAGE_REGION_KEYS) {
    drafts[getPhiBuilderRegionDraftKey(input.area, regionKey, input.pageKey)] = {
      ...getPhiBuilderDefaultRegionDraft(regionKey),
      rootNode: null,
    };
  }

  return drafts;
}

export async function createPhiDeveloperBuilderPageDraft(input: {
  area: PhiDeveloperBuilderArea;
  pageKey: string;
  storagePath: string;
  title: string;
  description?: string | null;
  pathname?: string | null;
}) {
  const drafts = createPhiDeveloperBuilderInitialPageDrafts(input);
  const areaMask = resolvePhiBuilderAreaMask(input.area);
  const cmsArea = resolvePhiBuilderAreaAsCmsArea(input.area);
  const pagePath = input.storagePath;
  const pageRegionConfigs = Object.fromEntries(
    PHI_BUILDER_PAGE_REGION_KEYS.map((regionKey) => [
      regionKey,
      serializePhiDeveloperBuilderRegionConfig(
        regionKey,
        drafts[getPhiBuilderRegionDraftKey(input.area, regionKey, input.pageKey)] ?? getPhiBuilderDefaultRegionDraft(regionKey),
      ),
    ]),
  ) as Record<string, unknown>;

  const result = await postCmsDraft("/api/site/cms/page/create", {
    area: cmsArea,
    path: pagePath,
    sourcePreset: null,
    pageMeta: {
      title: input.title,
      description: input.description ?? null,
    },
    page: {
      status: 1,
      flags: 0,
      visibilityMask: areaMask,
      heroRootLayoutNodeId: null,
      headerBottomRootLayoutNodeId: null,
      siderRightRootLayoutNodeId: null,
      contentRootLayoutNodeId: null,
      footerTopRootLayoutNodeId: null,
      drawerRightRootLayoutNodeId: null,
      layoutConfig: {
        pageRegionConfigs,
      },
    },
    overlays: [],
    layoutNodes: [],
    contentWidgets: [],
    // A Page somebody just made has no Controllers to tell anything yet.
    controllerSettings: [],
  });
  storePhiDeveloperBuilderDraftAllocation(
    createPhiBuilderDraftAllocationKey(input.area, input.pageKey, "page"),
    result,
  );

  return {
    savedScopes: 1,
    revisionId: result.revisionId,
    version: result.version,
    nextNodeSequence: result.nextNodeSequence,
    previewHref:
      result.revisionId != null
        ? buildPhiBuilderLivePreviewHref(
            input.area,
            input.pageKey,
            [{ key: input.pageKey, title: input.title, storagePath: input.storagePath }],
            "pages",
            result.revisionId,
          )
        : null,
  };
}

export async function previewPhiDeveloperBuilderDraft(
  state: Pick<
    PhiDeveloperBuilderWorkspaceState,
    "area" | "pageKey" | "areaPresetSourcesByArea"
  > & PhiBuilderOfferedCatalogState,
  workspaceKind: PhiDeveloperBuilderWorkspaceKind,
  options: {
    viewer: PhiAccessViewer;
    pathname?: string | null;
    scope?: {
      area: PhiDeveloperBuilderArea;
      pageKey: string;
    };
  },
) {
  const area = options.scope?.area ?? state.area;
  const shellPreview = workspaceKind === "structure"
    ? resolvePhiBuilderShellPreviewPage(state, area, options.viewer)
    : null;
  if (shellPreview?.pageKey === null) {
    throw new Error(`No linked page in the ${area} Area is available for the shell preview.`);
  }
  const pageKey = shellPreview?.pageKey ?? options.scope?.pageKey ?? state.pageKey;
  const pages = shellPreview?.pages ?? resolvePhiBuilderActivePageCatalog(
    area,
    state.modulePresetPagesByArea,
    state.customPages,
    state.persistedPageCatalogByArea,
  );
  const areaPresetSource = state.areaPresetSourcesByArea[area] ?? null;

  const draft =
    workspaceKind === "structure"
      ? await getCmsDraft("/api/site/cms/area/draft", {
          area,
          ownerModuleId: areaPresetSource?.ownerModuleId,
          presetKey: areaPresetSource?.presetKey,
        })
      : await getCmsDraft("/api/site/cms/page/draft", {
          area,
          ...resolvePhiBuilderPageDraftAddress(area, pageKey, pages),
        });

  /*
   * No saved draft is not a failure: what the preview has to show is then what is published, so it
   * opens the live page. A read that failed still throws -- that is not knowing, which is different
   * from there being nothing.
   */
  if (!draft || !Number.isInteger(draft.revisionId) || (draft.revisionId as number) <= 0) {
    return {
      revisionId: null,
      previewHref: buildPhiBuilderLiveHref(area, pageKey, pages, workspaceKind),
    };
  }

  return {
    revisionId: draft.revisionId,
    previewHref: buildPhiBuilderLivePreviewHref(
      area,
      pageKey,
      pages,
      workspaceKind,
      draft.revisionId as number,
    ),
  };
}

type PhiBuilderTreeDraftState = Pick<
  PhiDeveloperBuilderWorkspaceState,
  "area" | "pageKey" | "pageMetaDrafts" | "deletedPageDrafts" | "draftAllocations" | "runtimeModuleDefinitions" | "runtimeModuleIdsByArea" | "modulePresetPagesByArea" | "customPages" | "persistedPageCatalogByArea" | "areaPresetSourcesByArea" | "areaRootRouteDrafts" | "areaRootRoutes" | "areaMetaDrafts" | "areaMeta"
  | "areaControllerSettings" | "pageControllerSettings" | "areaShellsByArea"
>;

type PhiBuilderTreeDraftOptions = {
  builderPlugins: readonly PhiBuilderPluginMeta[];
  pathname?: string | null;
  scope?: {
    area: PhiDeveloperBuilderArea;
    pageKey: string;
  };
};

/** Saves the Page or Shell on screen, and says which address and revision a publish or a submit names. */
async function savePhiBuilderTreeForRelease(
  state: PhiBuilderTreeDraftState,
  regionDrafts: Record<string, PhiDeveloperBuilderRegionDraft>,
  workspaceKind: PhiDeveloperBuilderWorkspaceKind,
  options: PhiBuilderTreeDraftOptions,
) {
  const area = options.scope?.area ?? state.area;
  const pageKey = options.scope?.pageKey ?? state.pageKey;
  const pages = resolvePhiBuilderActivePageCatalog(
    area,
    state.modulePresetPagesByArea,
    state.customPages,
    state.persistedPageCatalogByArea,
  );
  // Taken before the save, like the Area's: the address of the draft that is about to be released.
  const pageAddress = resolvePhiBuilderPageDraftAddress(area, pageKey, pages);
  const areaPresetSource = state.areaPresetSourcesByArea[area] ?? null;
  const saved = await savePhiDeveloperBuilderDraft(state, regionDrafts, workspaceKind, options);
  const revisionId = saved.revisionId;
  if (!Number.isInteger(revisionId) || (revisionId as number) <= 0) {
    throw new Error("Draft save did not return a revision.");
  }

  const address = workspaceKind === "structure"
    ? {
        area,
        ownerModuleId: areaPresetSource?.ownerModuleId,
        presetKey: areaPresetSource?.presetKey,
        revisionId: revisionId as number,
      }
    : { area, ...pageAddress, revisionId: revisionId as number };

  return { area, pageKey, saved, address, path: workspaceKind === "structure" ? "area" : "page" };
}

/**
 * Publishes the Page or Shell on screen with its texts. `published` is null where the author answered the
 * question about others' texts with Cancel: the draft is saved, nothing is live.
 */
export async function publishPhiDeveloperBuilderDraft(
  state: PhiBuilderTreeDraftState,
  regionDrafts: Record<string, PhiDeveloperBuilderRegionDraft>,
  workspaceKind: PhiDeveloperBuilderWorkspaceKind,
  options: PhiBuilderTreeDraftOptions & { askTextsByOthers: PhiBuilderAskTextsByOthers },
) {
  const release = await savePhiBuilderTreeForRelease(state, regionDrafts, workspaceKind, options);
  const published = await publishPhiBuilderTreeWithTexts(
    `/api/site/cms/${release.path}/publish`,
    release.address,
    options.askTextsByOthers,
  );
  if (published) {
    clearPhiDeveloperBuilderDraftAllocation({ area: release.area, pageKey: release.pageKey, workspaceKind });
  }

  return { ...release.saved, published };
}

/** Saves the Page or Shell on screen and puts it forward for release, with its changed texts. */
export async function submitPhiDeveloperBuilderDraft(
  state: PhiBuilderTreeDraftState,
  regionDrafts: Record<string, PhiDeveloperBuilderRegionDraft>,
  workspaceKind: PhiDeveloperBuilderWorkspaceKind,
  options: PhiBuilderTreeDraftOptions,
) {
  const release = await savePhiBuilderTreeForRelease(state, regionDrafts, workspaceKind, options);
  await postCmsAction(`/api/site/cms/${release.path}/submit`, release.address);
  return { ...release.saved, submittedRevisionId: release.address.revisionId };
}

/** Puts a Module draft forward as the server holds it. */
export async function submitPhiDeveloperBuilderModulesServerDraft(
  area: PhiDeveloperBuilderArea,
  revisionId: number,
) {
  await postCmsAction("/api/site/cms/area/modules/submit", {
    area: resolvePhiBuilderAreaAsCmsArea(area),
    revisionId,
  });
}

/** Saves the Area's Module selection and puts it forward for release. */
export async function submitPhiDeveloperBuilderModulesDraft(
  state: Parameters<typeof savePhiDeveloperBuilderModulesDraft>[0],
  options: { scope: { area: PhiDeveloperBuilderArea } },
) {
  const saved = await savePhiDeveloperBuilderModulesDraft(state, options);
  await submitPhiDeveloperBuilderModulesServerDraft(options.scope.area, saved.revisionId);
  return saved;
}

/** Takes a submission back; the address carries the submitted revision (`…/submit?…&revisionId=`). */
export async function withdrawPhiBuilderSubmission(withdrawUrl: string) {
  const response = await fetch(withdrawUrl, { method: "DELETE" });
  const body = (await response.json().catch(() => null)) as { error?: string; code?: string } | null;
  if (!response.ok) {
    throw new Error(readPhiCmsRefusalMessage(body, "Withdrawing the submission failed."));
  }
}
