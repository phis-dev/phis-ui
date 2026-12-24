// @vitest-environment happy-dom
import { act, cleanup, render } from "@testing-library/react";
import { PHI_RELEASE_DEFAULT_LABELS } from "../../../components/widgets/label-types/release";
import { Suspense, use, useEffect, useMemo, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PHI_WORKSPACE_CATALOG_SCOPE } from "../../../components/workspace/catalog-store";
import type { PhiBuilderPersistedPageCatalogEntry } from "../../../helpers/cms-page-catalog";
import { createPhiPageReference } from "../../../types/references";

/*
 * What a discard and a publish change on the server has to reach the workspace, which keeps its drafts and
 * its Page catalog across a server render.
 */

const stubs = vi.hoisted(() => ({
  refresh: vi.fn(),
  replace: vi.fn(),
  confirm: null as null | (() => Promise<void>),
  persisted: [] as unknown[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: stubs.refresh, replace: stubs.replace }) }));
vi.mock("../../../components/controls/phi-confirm-dialog", () => ({
  usePhiConfirmDialog: () => ({
    confirm: (request: { onConfirm: () => Promise<void> }) => {
      stubs.confirm = request.onConfirm;
    },
    confirmDialog: null,
  }),
}));
vi.mock("../../../components/runtime/use-phi-application-feedback", () => ({
  usePhiApplicationFeedback: () => ({ showMessage: vi.fn() }),
}));
vi.mock("./plugin-meta-store", () => ({ usePhiBuilderModuleMetas: () => ({ plugins: [] }) }));
vi.mock("./clients/canvas-widget", () => ({ PhiDeveloperBuilderCanvasWidgetClient: () => null }));
vi.mock("../../../helpers/cms-draft-delete", () => ({ deleteCmsDraft: vi.fn(async () => {}) }));
vi.mock("./page-catalog-client", () => ({ loadPhiBuilderPersistedPageCatalog: async () => stubs.persisted }));
vi.mock("./persistence", async (original) => ({
  ...(await original<typeof import("./persistence")>()),
  publishPhiDeveloperBuilderDraft: vi.fn(async () => ({ revisionId: 2, published: { contents: 0, withdrawn: 0 } })),
}));

import { usePhiBuilderDraftCommandController } from "./controller/draft-command-controller";
import { PhiDeveloperBuilderPagesWorkspaceWidgetClient } from "./clients/pages-workspace";
import { usePhiBuilderRegionDraftHydration } from "./clients/use-region-draft-hydration";
import {
  builderWorkspaceStore,
  getPhiDeveloperRegionDraftsSnapshot,
  markPhiBuilderPageDeleted,
  restorePhiDeveloperRegionDrafts,
  setPhiBuilderCommandWorkspace,
  setPhiDeveloperRegionDraft,
  usePhiDeveloperBuilderWorkspaceState,
} from "./developer-workspace-store";
import { getPhiBuilderPageDraftKey, getPhiBuilderRegionDraftKey } from "./region-keys";
import { getPhiBuilderDefaultRegionDraft } from "./region-defaults";
import { storePhiWorkspacePersistedPages } from "./workspace-catalog-actions";

const page = (path: string, pendingPath: string | null = null): PhiBuilderPersistedPageCatalogEntry => ({
  id: 7,
  reference: createPhiPageReference({ kind: "site", pageScopeId: 7 }),
  path,
  tombstoned: false,
  pendingPath,
});

const contentKey = getPhiBuilderRegionDraftKey("public", "content", "a");
const metaKey = getPhiBuilderPageDraftKey("public", "page_meta", "a");
const deleteKey = getPhiBuilderPageDraftKey("public", "page_delete", "a");
const DRAFT_KEYS = [contentKey];

const answer = (title: string) => ({
  drafts: { [contentKey]: { ...getPhiBuilderDefaultRegionDraft("content"), regionConfig: { title } } },
  meta: { title, description: null, index: true, isDeleted: false, shareImage: null, controllerSettings: [] },
});

/* What the rendered workspace hands the test. */
const workspace = {} as {
  serve: (next: Promise<ReturnType<typeof answer>>) => void;
  commands: ReturnType<typeof usePhiBuilderDraftCommandController>;
  catalogKeys: string[];
};

function Workspace({ first, pageKey }: { first: Promise<ReturnType<typeof answer>>; pageKey: string }) {
  const [response, setResponse] = useState(first);
  const server = use(response);
  const state = usePhiDeveloperBuilderWorkspaceState();
  const commands = usePhiBuilderDraftCommandController({
    effectiveArea: "public",
    effectiveNavKey: "public:header",
    effectivePageKey: pageKey,
    pathname: "/builder/pages",
    captureHistoryHead: () => ({ head: null }),
    reportSaved: () => {},
    reread: () => {},
    submissions: [],
    releaseLabels: PHI_RELEASE_DEFAULT_LABELS,
    hasUnsavedChanges: false,
    state,
    viewer: {} as never,
    historyLabels: {} as never,
  });
  usePhiBuilderRegionDraftHydration({
    draftKeys: useMemo(() => DRAFT_KEYS, []),
    serverDrafts: server.drafts,
    builderMode: "editor",
    previewRegionDrafts: null,
  });
  useEffect(() => {
    Object.assign(workspace, {
      serve: setResponse,
      commands,
      catalogKeys: [
        ...(state.persistedPageCatalogByArea.public ?? []).map((entry) => entry.path!),
        ...(state.customPages.public ?? []).map((entry) => entry.key),
      ],
    });
  }, [commands, state]);
  return (
    <PhiDeveloperBuilderPagesWorkspaceWidgetClient pageMeta={server.meta as never} pageMetaArea="public" pageMetaPageKey="a" />
  );
}

async function mount(first: ReturnType<typeof answer>) {
  const response = Promise.resolve(first);
  const view = (pageKey: string) => (
    <Suspense fallback={null}>
      <Workspace first={response} pageKey={pageKey} />
    </Suspense>
  );
  const rendered = await act(async () => render(view("a")));
  return { open: (pageKey: string) => act(async () => rendered.rerender(view(pageKey))) };
}

const contentTitle = () => getPhiDeveloperRegionDraftsSnapshot()[contentKey]?.regionConfig?.title;
const tool = () => builderWorkspaceStore.getSnapshot(PHI_WORKSPACE_CATALOG_SCOPE);

beforeEach(() => {
  window.history.replaceState(null, "", "/builder/pages?phiBuilderArea=public&phiBuilderPage=a");
  restorePhiDeveloperRegionDrafts({ [contentKey]: null });
  storePhiWorkspacePersistedPages("public", [page("/a")]);
  setPhiBuilderCommandWorkspace("pages");
});

afterEach(cleanup);

describe("a discarded Page draft", () => {
  it("leaves the client once the server has answered anew, a pending deletion with it", async () => {
    await mount(answer("published"));
    let arrive!: (next: ReturnType<typeof answer>) => void;
    stubs.refresh.mockImplementation(() => workspace.serve(new Promise((resolve) => {
      arrive = resolve;
    })));
    act(() => {
      setPhiDeveloperRegionDraft(contentKey, answer("draft").drafts[contentKey]!);
      markPhiBuilderPageDeleted(deleteKey);
    });

    act(() => workspace.commands.runBuilderCommand("reset"));
    await act(async () => stubs.confirm!());
    // Nothing is dropped before the answer: the old props would only hand the draft back.
    expect(contentTitle()).toBe("draft");

    await act(async () => arrive(answer("published")));
    expect(contentTitle()).toBe("published");
    expect(tool().pageMetaDrafts[metaKey]?.title).toBe("published");
    expect(tool().pageControllerSettings[metaKey]).toEqual([]);
    expect(tool().deletedPageDrafts[deleteKey]).not.toBe(true);
  });
});

describe("a published rename", () => {
  it("moves the Builder to the Page's new key and then drops the old one", async () => {
    storePhiWorkspacePersistedPages("public", [page("/a", "/b")]);
    stubs.persisted = [page("/b")];
    const view = await mount(answer("published"));

    await act(async () => workspace.commands.runBuilderCommand("publish"));

    expect(stubs.replace).toHaveBeenCalledWith(
      "/builder/pages?phiBuilderArea=public&phiBuilderPage=b",
      { scroll: false },
    );
    // Both are listed while the address still names the old one.
    expect(workspace.catalogKeys).toEqual(["/b", "a"]);

    await view.open("b");
    expect(workspace.catalogKeys).toEqual(["/b"]);
  });
});
