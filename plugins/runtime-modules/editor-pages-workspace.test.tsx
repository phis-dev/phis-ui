import { isValidElement, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Beside the module system: it assembles the Editor Area's catalog, which the Editor Module may not reach.
 *
 * The workspace's server part against the Editor Area's real host and the Public Area's real catalog, with
 * what it reads from Core stood in: stored Pages, and the Pages a Module ships and nobody has saved.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ toString: () => "" }) }));
vi.mock("./editor/pages-workspace/client", () => ({
  PhiEditorPagesWorkspaceClient: () => null,
  PhiEditorTextFrame: () => null,
  PhiEditorInertWidget: () => null,
}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core.test", internalToken: "t" }),
}));
vi.mock("../../helpers/site-runtime", async (importOriginal) => ({
  ...await importOriginal<object>(),
  readPhiSiteRuntimeConfigSync: () => ({ site: { key: "skeleton" } }),
}));
vi.mock("../../gateway/tr", async (importOriginal) => {
  const translator = { trBulk: async (labels: readonly string[]) => [...labels] };
  return {
    ...await importOriginal<object>(),
    createGlobalTranslator: () => translator,
    createSiteTranslator: () => translator,
  };
});

const core = vi.hoisted(() => ({
  tree: null as unknown,
  modules: [] as string[],
  pages: [] as Record<string, unknown>[],
  contents: [] as Record<string, unknown>[],
}));

vi.mock("../../gateway/site-page", () => ({ getSiteCmsPageCatalog: async () => core.pages }));
vi.mock("../../gateway/site-area", () => ({
  getExactSiteArea: async () => ({
    modules: { revisionId: 1, config: { modules: { runtimeModules: core.modules } } },
    structure: null,
  }),
  getSiteAreaStructures: async () => [],
}));
vi.mock("../../server-helpers/cms-page-source.server", () => ({
  resolvePhiCmsPageFetchPath: (_area: string, path: string) => path,
  readPhiCmsPageSource: async () => ({ draftPage: null, resolvedPage: core.tree ? { page: core.tree } : null }),
}));
vi.mock("../../gateway/site-api-request", () => ({ fetchPhiSiteApi: async () => ({ contents: core.contents }) }));

import type { PhiCmsAreaKey } from "../../constants/cms-areas";
import { PhiCmsWidgetType } from "../../constants/cms-widget-types";
import { PHI_CMS_SEQUENTIAL_LAYOUT_SLOTS } from "../../constants/cms-layout-types";
import { createPhiCmsPresetNodes } from "../../helpers/cms-preset-nodes";
import {
  buildPhiBasePageContentScaffold,
  PHI_BASE_PAGE_LAYOUT_NODE_ID,
} from "../../components/regions/presets/phi-base-page-layout";
import { collectPhiSiteModuleServerAreaContributions } from "../../module-projection";
import { createPhiEditorCmsSiteBridge } from "../../next/areas/editor";
import { PHI_CORE_SERVER_BINDING } from "../../types";
import type { PhiBlockRuntime } from "../../types";
import { createPhiPresetCmsInstanceId } from "../../types/cms-instance-id";
import type { PhiCmsPageNode } from "../../types/cms";
import type { PhiCmsRuntimeRenderRegistry } from "../../types/cms-plugins";
import { createPhiPageReference } from "../../types/references";
import { PhiEditorInertWidget, PhiEditorPagesWorkspaceClient, PhiEditorTextFrame } from "./editor/pages-workspace/client";
import { savePhiEditorText } from "./editor/pages-workspace/requests";
import { PhiEditorPagesWorkspaceWidget } from "./editor/pages-workspace/workspace.server";

const HTML = PhiCmsWidgetType.Html;
const MARKDOWN = PhiCmsWidgetType.Markdown;
const IMAGE = PhiCmsWidgetType.Image;
const OTHER = PhiCmsWidgetType.SearchResults;
const SITE_MODULE = "@acme/site/modules/site";

const widget = (id: string, widgetType: string, config: Record<string, unknown>) =>
  ({ id, widgetType, parentLayoutNodeId: "root", config });

const nodeId = (nodeKey: string) =>
  createPhiPresetCmsInstanceId({ domain: "page", ownerModuleId: SITE_MODULE, presetKey: "docs", nodeKey });

/** The Page a Site package ships and nobody has saved. */
function buildShippedTree(page: PhiCmsPageNode) {
  const scaffold = buildPhiBasePageContentScaffold({ page, regionId: -900 });
  const nodes = createPhiCmsPresetNodes(page);
  return {
    page: nodes.page({ pageType: 0 }),
    overlays: [],
    regions: [scaffold.region],
    layoutNodes: [scaffold.layoutNode],
    contentWidgets: ([
      ["text", HTML, { html: "<p>Shipped</p>" }],
      ["prose", MARKDOWN, { markdown: "# Shipped" }],
      ["picture", IMAGE, { sourceKind: "asset", assetId: 5 }],
      ["other", OTHER, {}],
    ] as const).map(([key, type, config], index) => nodes.widget({
      id: nodeId(key),
      parentLayoutNodeId: PHI_BASE_PAGE_LAYOUT_NODE_ID,
      typeKey: type.slice(type.lastIndexOf("/") + 1),
      widgetType: type,
      slotIndex: PHI_CMS_SEQUENTIAL_LAYOUT_SLOTS[1].slotIndex,
      sortOrder: (index + 1) * 10,
      label: key,
      config,
    } as never)),
  };
}

const siteModules = collectPhiSiteModuleServerAreaContributions({
  placements: [{ moduleId: SITE_MODULE, eligibleAreas: ["public"] }],
  contributions: [{
    moduleId: SITE_MODULE,
    catalogEntry: {
      definition: {
        moduleId: SITE_MODULE,
        kind: "module",
        serverBinding: PHI_CORE_SERVER_BINDING,
        title: "Acme",
        description: "Acme pages.",
        category: "content",
        icon: "antd:file-text",
        sourceLocale: "de",
      },
      widgets: [],
      layouts: [],
      routes: [{
        ownerModuleId: SITE_MODULE,
        presetKey: "docs",
        presetVersion: 1,
        area: "public",
        title: "Docs",
        path: "/docs",
        loadTree: async ({ page }: { page: PhiCmsPageNode }) => buildShippedTree(page),
      }],
      load: async () => ({}),
    },
  }],
} as never);

type Props = {
  canvas: ReactElement;
  texts: { instanceId: string; value: unknown; versionId: number | null; storage: string }[];
  pageValue: string | null;
  pageOptions: { value: string; label: string }[];
  place: Record<string, unknown>;
  shippedNotes: string[];
  sourceError: string | null;
};

const bridge = createPhiEditorCmsSiteBridge(siteModules);
const runtimeFor = (searchParams: Record<string, string>) => ({
  site: { id: 1, key: "skeleton", sourceLocale: "en", defaultLocale: "en", locales: ["en"] },
  locale: { current: "en" },
  area: "editor" satisfies PhiCmsAreaKey,
  viewer: { access: "authenticated", roleClaims: [], groupClaims: [] },
  request: { searchParams },
}) as unknown as PhiBlockRuntime;

async function open(searchParams: Record<string, string>) {
  const runtime = runtimeFor(searchParams);
  const element = await PhiEditorPagesWorkspaceWidget({
    runtime,
    registry: {
      runtimeModuleCatalog: bridge.runtimeModuleCatalog,
      serverCapabilities: null,
    } as unknown as PhiCmsRuntimeRenderRegistry,
  });
  expect(isValidElement(element) && element.type).toBe(PhiEditorPagesWorkspaceClient);
  return { runtime, props: (element as ReactElement<Props>).props };
}

async function drawWith({ runtime, props }: { runtime: PhiBlockRuntime; props: Props }) {
  const { registry } = props.canvas.props as {
    registry: { previewWidgetPluginsByType: Map<string, { renderPreview: (args: unknown) => Promise<ReactElement> }> };
  };
  return (type: string, id: string) => registry.previewWidgetPluginsByType.get(type)!
    .renderPreview({ widget: widget(id, type, {}), config: {}, runtime });
}

const docs = createPhiPageReference({ kind: "module", ownerModuleId: SITE_MODULE, presetKey: "docs" });

beforeEach(() => {
  // What Public selects holds Modules the Editor Area has no part of.
  core.modules = ["@phis/ui/modules/search", "@phis/ui/modules/news", SITE_MODULE];
  core.tree = null;
  core.pages = [];
  core.contents = [];
});

describe("the Pages workspace's server part", () => {
  it("draws a stored Public Page with a Core text and names a Widget the Editor Area does not carry", async () => {
    core.pages = [{ id: 7, path: "/walk", publishedRevisionId: 1, ownerModuleId: null, presetKey: null }];
    core.tree = {
      regions: [],
      overlays: [],
      layoutNodes: [],
      contentWidgets: [widget("text", HTML, { html: "<p>Hello</p>" }), widget("other", OTHER, {})],
    };
    const opened = await open({ area: "public", page: "/walk" });
    expect(opened.props.pageValue).toBe(createPhiPageReference({ kind: "site", pageScopeId: 7 }));
    expect(opened.props.texts.map((text) => text.instanceId)).toEqual(["text"]);
    expect(opened.props.shippedNotes).toEqual([]);
    const draw = await drawWith(opened);
    expect((await draw(HTML, "text")).type).toBe(PhiEditorTextFrame);
    // Named in its place, inert, instead of taking the Page down.
    expect((await draw(OTHER, "other")).type).toBe(PhiEditorInertWidget);
  });

  it("opens a Module Page nobody saved with the shipped words as fields", async () => {
    const opened = await open({ area: "public", page: docs });
    expect(opened.props.sourceError).toBeNull();
    expect(opened.props.texts.map((text) => [text.instanceId, text.storage, text.value, text.versionId])).toEqual([
      [nodeId("text"), "html", "<p>Shipped</p>", null],
      [nodeId("prose"), "markdown", "# Shipped", null],
      [nodeId("picture"), "asset", 5, null],
    ]);
    expect(opened.props.place).toEqual({ scope: "page", path: "/docs", ownerModuleId: SITE_MODULE, presetKey: "docs" });
    expect(opened.props.shippedNotes).toEqual([
      expect.stringContaining("as its Module ships it"),
      "The shipped texts are in German. Write yours in English.",
    ]);
    const draw = await drawWith(opened);
    expect((await draw(MARKDOWN, nodeId("prose"))).type).toBe(PhiEditorTextFrame);
    expect((await draw(OTHER, nodeId("other"))).type).toBe(PhiEditorInertWidget);
  });

  it("lays the current content over the shipped tree", async () => {
    core.contents = [{
      instanceId: nodeId("prose"), contentId: 3, currentVersionId: 4, publishedVersionId: null,
      submittedVersionId: null, withdrawn: false, value: "# Ours", currentWrittenBy: null, currentWrittenAt: null,
    }];
    const { props } = await open({ area: "public", page: docs });
    expect(props.texts.find((text) => text.instanceId === nodeId("prose"))).toMatchObject({ value: "# Ours", versionId: 4 });
  });

  it("saves a changed text as content with the shipped Page's place", async () => {
    const { props } = await open({ area: "public", page: docs });
    const sent = vi.fn(async (_url: unknown, _init?: RequestInit) =>
      new Response(JSON.stringify({ contentId: 3, versionId: 4, value: "# Ours" }), { status: 200 }));
    vi.stubGlobal("fetch", sent);
    const prose = props.texts.find((text) => text.instanceId === nodeId("prose"))!;
    await savePhiEditorText({ ...prose, value: "# Ours" } as never, "public", props.place as never);
    vi.unstubAllGlobals();
    expect(JSON.parse(sent.mock.calls[0]![1]!.body as string)).toEqual({
      instanceId: nodeId("prose"),
      storage: "markdown",
      value: "# Ours",
      baseVersionId: null,
      area: "public",
      place: { scope: "page", path: "/docs", ownerModuleId: SITE_MODULE, presetKey: "docs" },
    });
  });

  it("opens a header and footer nobody saved as the Area's Shell ships them", async () => {
    const { props } = await open({ area: "public", page: "chrome" });
    expect(props.sourceError).toBeNull();
    expect(props.canvas).not.toBeNull();
    expect(props.place).toEqual({ scope: "area" });
    expect(props.texts.length).toBeGreaterThan(0);
    expect(props.shippedNotes[0]).toContain("header and footer is shown as its Module ships it");
  });

  it("lists every Module Page the Area answers on once, stored ones in its place and deleted ones not at all", async () => {
    const shipped = await open({ area: "public" });
    const values = shipped.props.pageOptions.map((option) => option.value);
    expect(new Set(values).size).toBe(values.length);
    expect(values[0]).toBe("chrome");
    expect(shipped.props.pageOptions).toContainEqual({ value: docs, label: "/docs (as shipped)" });

    const stored = { id: 9, path: "/docs", ownerModuleId: SITE_MODULE, presetKey: "docs", tombstoned: false };
    core.pages = [{ ...stored, publishedRevisionId: 2, workingDraftRevisionId: null }];
    expect((await open({ area: "public" })).props.pageOptions.filter((option) => option.value === docs))
      .toEqual([{ value: docs, label: "/docs" }]);

    core.pages = [{ ...stored, publishedRevisionId: null, workingDraftRevisionId: null }];
    expect((await open({ area: "public" })).props.pageOptions).toContainEqual({ value: docs, label: "/docs (as shipped)" });

    core.pages = [{ ...stored, tombstoned: true, publishedRevisionId: 2 }];
    expect((await open({ area: "public" })).props.pageOptions.map((option) => option.value)).not.toContain(docs);
  });
});
