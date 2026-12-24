import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PHI_WORKSPACE_CATALOG_SCOPE } from "../../../components/workspace/catalog-store";
import type { PhiBuilderPluginMeta } from "../../../types/builder";
import type { PhiCmsContentWidgetNode } from "../../../types/cms";
import { createPhiDraftCmsInstanceId } from "../../../types/cms-instance-id";
import {
  builderWorkspaceStore,
  getPhiDeveloperRegionDraftsSnapshot,
  restorePhiDeveloperRegionDrafts,
  setPhiDeveloperBuilderPageControllerSettings,
  setPhiDeveloperRegionDraft,
} from "./developer-workspace-store";
import type { PhiDeveloperBuilderRegionDraft } from "./developer-workspace-types";
import { phiBuilderHistory, type PhiBuilderHistorySnapshot } from "./history";
import { publishPhiDeveloperBuilderDraft, savePhiDeveloperBuilderDraft } from "./persistence";
import { getPhiBuilderDefaultRegionDraft } from "./region-defaults";
import { getPhiBuilderPageDraftKey, getPhiBuilderRegionDraftKey } from "./region-keys";

/*
 * A save writes a new content version and answers it; the Builder's next save has to build on that one,
 * or Core refuses it, although nobody else wrote.
 */

const id = (sequence: number) => createPhiDraftCmsInstanceId({ domain: "page", draftRevisionId: 1, sequence });
const WIDGET = id(2);
const DRAFT_KEY = getPhiBuilderRegionDraftKey("public", "content", "a");
const HISTORY = "pages:public:a";
const PLUGINS = [{
  kind: "widget",
  pluginKey: "@acme/test/widgets",
  typeKey: "text",
  contentBinding: { storage: "text", sourceField: "text" },
}] as unknown as PhiBuilderPluginMeta[];

type Write = { path: string; contentWidgets?: Array<{ contentVersionId: number | null }> };
let writes: Write[] = [];
let contentVersions: unknown;

beforeEach(() => {
  writes = [];
  contentVersions = {};
  restorePhiDeveloperRegionDrafts({ [DRAFT_KEY]: null });
  phiBuilderHistory.clear(HISTORY);
  setPhiDeveloperBuilderPageControllerSettings(getPhiBuilderPageDraftKey("public", "page_meta", "a"), []);
  vi.stubGlobal("fetch", async (path: string, init?: { method?: string; body?: string }) => {
    const url = String(path);
    if (init?.method !== "POST") return { ok: true, status: 200, json: async () => ({ revisionId: null }) };
    writes.push({ ...(JSON.parse(init.body ?? "{}") as Omit<Write, "path">), path: url });
    return {
      ok: true,
      status: 200,
      json: async () => url.endsWith("/publish")
        ? { revisionId: 1, contents: [], withdrawnContents: [] }
        : { revisionId: 1, version: 1, nextNodeSequence: 3, sourcePreset: null, contentVersions },
    };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function draft(text: string, contentVersionId: number | null): PhiDeveloperBuilderRegionDraft {
  const widget = {
    id: WIDGET,
    widgetType: "@acme/test/widgets/text",
    slotIndex: 0,
    sortOrder: 0,
    config: { text },
    contentVersionId,
  } as unknown as PhiCmsContentWidgetNode;
  return {
    ...getPhiBuilderDefaultRegionDraft("content"),
    rootNode: {
      id: id(1),
      widgetType: "@acme/test/layouts/flex",
      slotIndex: 0,
      sortOrder: 0,
      config: {},
      childLayouts: [],
      childWidgets: [widget],
    } as unknown as PhiDeveloperBuilderRegionDraft["rootNode"],
  };
}

const type = (text: string) => setPhiDeveloperRegionDraft(
  DRAFT_KEY,
  draft(text, getPhiDeveloperRegionDraftsSnapshot()[DRAFT_KEY]?.rootNode?.childWidgets?.[0]?.contentVersionId ?? null),
  { history: { context: HISTORY, action: { key: "edit" } as never } },
);

const apply = (snapshot: PhiBuilderHistorySnapshot) => {
  if (snapshot.kind === "regionDrafts") restorePhiDeveloperRegionDrafts(snapshot.drafts);
};

function state() {
  return {
    ...builderWorkspaceStore.getSnapshot(PHI_WORKSPACE_CATALOG_SCOPE),
    area: "public" as const,
    pageKey: "a",
    modulePresetPagesByArea: { public: [{ key: "a", title: "A", storagePath: "/a" }] },
    customPages: {},
    persistedPageCatalogByArea: {},
    areaPresetSourcesByArea: {},
  } as unknown as Parameters<typeof publishPhiDeveloperBuilderDraft>[0];
}

const options = { builderPlugins: PLUGINS };

/** Saves, answering `version` for the Widget, and returns the version the save stated. */
async function save(version: number) {
  contentVersions = { [WIDGET]: version };
  await savePhiDeveloperBuilderDraft(state(), getPhiDeveloperRegionDraftsSnapshot(), "pages", options);
  return writes.at(-1)!.contentWidgets![0]!.contentVersionId;
}

describe("the content version a later save states", () => {
  it("is the one the last save answered, through undo and redo, without a history step", async () => {
    type("One");
    expect(await save(10)).toBeNull();
    type("Two");
    const head = phiBuilderHistory.getHead(HISTORY);
    expect(await save(11)).toBe(10);
    expect(phiBuilderHistory.getHead(HISTORY)).toBe(head);

    phiBuilderHistory.undo(HISTORY, apply);
    expect(await save(12)).toBe(11);
    phiBuilderHistory.redo(HISTORY, apply);
    expect(await save(13)).toBe(12);
  });

  it("is the server's where a Draft read anew is ahead", async () => {
    type("One");
    await save(20);
    restorePhiDeveloperRegionDrafts({ [DRAFT_KEY]: draft("Theirs", 25) });
    expect(await save(26)).toBe(25);
  });

  it("is adopted from the save a publish makes first", async () => {
    type("One");
    contentVersions = { [WIDGET]: 30 };
    await publishPhiDeveloperBuilderDraft(state(), getPhiDeveloperRegionDraftsSnapshot(), "pages", {
      ...options,
      askTextsByOthers: async () => "cancel",
    });
    expect(writes.map((write) => write.path)).toEqual(["/api/site/cms/page", "/api/site/cms/page/publish"]);
    type("Two");
    expect(await save(31)).toBe(30);
  });

  it.each([undefined, { [WIDGET]: "10" }, []])("fails on an answer with contentVersions %j", async (answered) => {
    type("One");
    contentVersions = answered;
    await expect(savePhiDeveloperBuilderDraft(state(), getPhiDeveloperRegionDraftsSnapshot(), "pages", options))
      .rejects.toThrow("contentVersions");
  });
});
