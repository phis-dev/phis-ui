// @vitest-environment happy-dom
import { act, cleanup, render } from "@testing-library/react";
import { PHI_RELEASE_DEFAULT_LABELS } from "../../../components/widgets/label-types/release";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PHI_WORKSPACE_CATALOG_SCOPE, phiWorkspaceCatalogStore } from "../../../components/workspace/catalog-store";
import type { PhiTableProviderRegistration } from "../../../components/widgets/client/shared/phi-table-provider";
import type { PhiRuntimeModuleDefinition, PhiRuntimeModuleId } from "../../../types";

/*
 * Edits of the Builder that were lost or could not be taken back: two Module switches in a row, a
 * Module publish beside a draft saved elsewhere, a re-render over an unsaved selection, a Navigation
 * undo after a save, a restored Navigation, one Page's meta undo, a save that finishes late.
 */

const stubs = vi.hoisted(() => ({
  registration: null as unknown,
  usage: [] as Array<(entries: unknown[]) => void>,
  signals: [] as Array<{ channel: string; value: unknown }>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../../../components/widgets/client/shared/phi-table-provider", () => ({
  PhiTableProviderClient: ({ registration }: { registration: unknown }) => {
    stubs.registration = registration;
    return null;
  },
}));
vi.mock("./module-usage-client", () => ({
  loadPhiBuilderModuleBlockUsage: () => new Promise((resolve) => stubs.usage.push(resolve)),
}));
vi.mock("./navigation-persistence", async (original) => ({
  ...(await original<typeof import("./navigation-persistence")>()),
  loadPhiBuilderNavigationScope: vi.fn(async (_key: string, descriptorSurface: unknown) => ({
    draftRevisionId: null,
    navigation: {
      key: "public:header",
      label: "Header",
      descriptorSurface,
      items: [{
        id: "n-1", source: "custom", ownerModuleId: null, kind: "link", label: "Before",
        href: "https://example.com", external: true, hidden: false, children: [],
      }],
    },
  })),
}));
vi.mock("./persistence", async (original) => ({
  ...(await original<typeof import("./persistence")>()),
  getPhiDeveloperBuilderModulesServerDrafts: vi.fn(async (areas: readonly string[]) =>
    areas.includes("app") ? [{ area: "app", revisionId: 5 }] : []),
  publishPhiDeveloperBuilderModulesDraft: vi.fn(async () => ({})),
  publishPhiDeveloperBuilderModulesServerDraft: vi.fn(async () => {}),
}));
vi.mock("./plugin-meta-store", () => ({ usePhiBuilderModuleMetas: () => ({ plugins: [] }) }));
vi.mock("./clients/canvas-widget", () => ({ PhiDeveloperBuilderCanvasWidgetClient: () => null }));
vi.mock("../../../components/controls/phi-confirm-dialog", () => ({
  usePhiConfirmDialog: () => ({ confirm: vi.fn(), confirmDialog: null }),
}));
vi.mock("../../../components/runtime/use-phi-application-feedback", () => ({
  usePhiApplicationFeedback: () => ({ showMessage: vi.fn() }),
}));
vi.mock("../../../components/runtime/runtime-signal-bus", async (original) => ({
  ...(await original<typeof import("../../../components/runtime/runtime-signal-bus")>()),
  usePhiSignalDispatcher: () => (signal: { channel: string; value: unknown }) => stubs.signals.push(signal),
  usePhiSignalListener: () => {},
}));

import { usePhiBuilderDraftCommandController } from "./controller/draft-command-controller";
import {
  usePhiBuilderDraftStatusController,
} from "./controller/draft-status-controller";
import {
  builderWorkspaceStore,
  clearPhiBuilderModuleAreasDirty,
  getPhiDeveloperBuilderStateSnapshot,
  invalidatePhiBuilderDraftContext,
  markPhiBuilderModuleAreasDirty,
  restorePhiBuilderPageMetaDrafts,
  setPhiBuilderCommandWorkspace,
  setPhiBuilderPageMetaDraft,
  usePhiDeveloperBuilderWorkspaceState,
} from "./developer-workspace-store";
import { capturePhiBuilderPageMetaHistoryState, createPhiBuilderHistoryContext, phiBuilderHistory } from "./history";
import {
  clearPhiBuilderNavigationDraft,
  getPhiBuilderNavigationDraftSnapshot,
  setPhiBuilderNavigationDraft,
} from "./navigation-store";
import {
  publishPhiDeveloperBuilderModulesDraft,
  publishPhiDeveloperBuilderModulesServerDraft,
} from "./persistence";
import { loadPhiBuilderNavigationScope } from "./navigation-persistence";
import { PhiBuilderNavigationTableProviderClient } from "./services/navigation-table";
import { PhiBuilderRuntimeModulesTableProviderClient } from "./services/runtime-modules-table";
import { applyPhiWorkspaceCatalogPreload, type PhiWorkspaceCatalogPreload } from "./workspace-catalog-actions";
import { createPhiBuilderCustomNavigationSurface } from "../../../helpers/cms-navigation-catalog";

const MODULE_A = "@phis/test/module-a" as PhiRuntimeModuleId;
const MODULE_B = "@phis/test/module-b" as PhiRuntimeModuleId;

const definition = (moduleId: PhiRuntimeModuleId): PhiRuntimeModuleDefinition => ({
  moduleId,
  kind: "module",
  eligibleAreas: ["admin"],
  serverBinding: { providerId: "@phis/core" as never, requiredCapabilities: [] },
  title: moduleId,
  description: "Test module.",
  category: "content",
  iconFamily: "widgets",
});

const catalog = () => phiWorkspaceCatalogStore.getSnapshot(PHI_WORKSPACE_CATALOG_SCOPE);
const patchCatalog = (fields: Record<string, unknown>) =>
  phiWorkspaceCatalogStore.patch(PHI_WORKSPACE_CATALOG_SCOPE, (current) => ({ ...current, ...fields }));
const registration = () => stubs.registration as PhiTableProviderRegistration;

beforeEach(() => {
  stubs.usage.length = 0;
  stubs.signals.length = 0;
  clearPhiBuilderModuleAreasDirty();
  patchCatalog({
    area: "public",
    catalogHydrated: true,
    runtimeModuleDefinitions: [definition(MODULE_A), definition(MODULE_B)],
    runtimeModuleIdsByArea: { admin: [MODULE_A, MODULE_B], app: [] },
    navigationSurfacesByArea: { public: [createPhiBuilderCustomNavigationSurface("public:header", "Header")] },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Module switches waiting for the server", () => {
  it("do not switch each other back on", async () => {
    await act(async () => render(<PhiBuilderRuntimeModulesTableProviderClient>{null}</PhiBuilderRuntimeModulesTableProviderClient>));
    const off = (moduleId: PhiRuntimeModuleId) => registration().mutate!({
      kind: "field", resourceKey: "modules", rowIdentity: moduleId,
      fieldKey: "area_admin", proposedValue: false,
    } as never);
    const first = off(MODULE_A);
    const second = off(MODULE_B);
    await vi.waitFor(() => expect(stubs.usage).toHaveLength(2));
    await act(async () => {
      stubs.usage.forEach((resolve) => resolve([]));
      await Promise.all([first, second]);
    });

    expect(catalog().runtimeModuleIdsByArea.admin).toEqual([]);
  });
});

function Commands() {
  const state = usePhiDeveloperBuilderWorkspaceState();
  const commands = usePhiBuilderDraftCommandController({
    effectiveArea: "public",
    effectiveNavKey: "public:header",
    effectivePageKey: "a",
    pathname: "/builder/modules",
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
  useEffect(() => {
    run.command = commands.runBuilderCommand;
  }, [commands]);
  return null;
}
const run = {} as { command: ReturnType<typeof usePhiBuilderDraftCommandController>["runBuilderCommand"] };

describe("publishing the Module selection", () => {
  it("publishes a draft of an unedited Area as the server holds it, without saving over it", async () => {
    setPhiBuilderCommandWorkspace("modules");
    markPhiBuilderModuleAreasDirty(["admin"]);
    await act(async () => render(<Commands />));
    await act(async () => run.command("publish"));

    await vi.waitFor(() => expect(publishPhiDeveloperBuilderModulesServerDraft).toHaveBeenCalledWith("app", 5));
    expect(vi.mocked(publishPhiDeveloperBuilderModulesDraft).mock.calls.map((call) => call[1].scope.area))
      .toEqual(["admin"]);
  });
});

describe("a server render over the workspace", () => {
  const preload = (unsavedModuleAreas: PhiWorkspaceCatalogPreload["unsavedModuleAreas"]) => ({
    runtimeModuleDefinitions: [],
    runtimeModuleIdsByArea: { admin: [MODULE_A], app: [MODULE_B] },
    unsavedModuleAreas,
    areaPresetSourcesByArea: {},
    areaShellsByArea: {},
    unresolvedModuleIdsByArea: {},
    serverUnavailableModules: {},
    publicRouteClaims: [],
    publicRoutePaths: [],
    activeCatalogs: { modulePresetPagesByArea: {}, navigationSurfacesByArea: {} },
    keys: {} as PhiWorkspaceCatalogPreload["keys"],
    normalizeArea: (area: string) => area,
  }) as unknown as PhiWorkspaceCatalogPreload;

  it("keeps the unsaved selection of an edited Area and takes the others", () => {
    applyPhiWorkspaceCatalogPreload(preload(["admin"]));

    expect(catalog().runtimeModuleIdsByArea).toMatchObject({ admin: [MODULE_A, MODULE_B], app: [MODULE_B] });
  });
});

describe("a Navigation", () => {
  const context = createPhiBuilderHistoryContext({ workspace: "navigation", area: "public", navKey: "public:header" });

  beforeEach(() => {
    clearPhiBuilderNavigationDraft("public:header");
    phiBuilderHistory.clear(context);
  });

  it("records the tree it was loaded as, so the first edit can be taken back", async () => {
    await act(async () => render(<PhiBuilderNavigationTableProviderClient>{null}</PhiBuilderNavigationTableProviderClient>));
    await act(async () => registration().mutate!({
      kind: "field", resourceKey: "navigationItems", rowIdentity: "n-1", fieldKey: "label",
      proposedValue: "After", params: { navKey: "public:header" },
    } as never));

    const before = phiBuilderHistory.getHead(context)?.before;
    expect(before?.kind === "navigation" && before.draft?.items[0]?.label).toBe("Before");
  });

  it("reads the tree again after a restored revision, though it had no draft", async () => {
    vi.mocked(loadPhiBuilderNavigationScope).mockClear();
    await act(async () => render(<PhiBuilderNavigationTableProviderClient>{null}</PhiBuilderNavigationTableProviderClient>));
    const read = () => registration().query!({ resourceKey: "navigationItems", params: { navKey: "public:header" } } as never);
    await act(async () => { await read(); await read(); });
    expect(loadPhiBuilderNavigationScope).toHaveBeenCalledTimes(1);

    invalidatePhiBuilderDraftContext({ workspace: "navigation", area: "public", navKey: "public:header" });
    await act(async () => { await read(); });
    expect(loadPhiBuilderNavigationScope).toHaveBeenCalledTimes(2);
  });

  it("drops the draft and history a restored revision replaced", () => {
    setPhiBuilderNavigationDraft("public:header", { key: "public:header", items: [] } as never, {
      history: { context, action: { key: "changeNavigation" } },
    });
    invalidatePhiBuilderDraftContext({ workspace: "navigation", area: "public", navKey: "public:header" });

    expect(getPhiBuilderNavigationDraftSnapshot("public:header")).toBeNull();
    expect(phiBuilderHistory.getHead(context)).toBeNull();
  });
});

describe("undoing Page meta", () => {
  it("leaves the other Pages' meta as it is", () => {
    setPhiBuilderPageMetaDraft("meta:a", { title: "A" });
    const before = capturePhiBuilderPageMetaHistoryState(getPhiDeveloperBuilderStateSnapshot(), "meta:a");
    setPhiBuilderPageMetaDraft("meta:a", { title: "A2" });
    setPhiBuilderPageMetaDraft("meta:b", { title: "B" });
    restorePhiBuilderPageMetaDrafts(before.drafts);

    expect(builderWorkspaceStore.getSnapshot(PHI_WORKSPACE_CATALOG_SCOPE).pageMetaDrafts)
      .toMatchObject({ "meta:a": { title: "A" }, "meta:b": { title: "B" } });
  });
});

describe("a save that finishes after the workspace moved on", () => {
  it("leaves the status of what is on screen alone", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ revisionId: null, submission: null })));
    const status = {} as { report: ReturnType<typeof usePhiBuilderDraftStatusController>["reportSaved"] };
    function Status({ navKey }: { navKey: string }) {
      const state = usePhiDeveloperBuilderWorkspaceState();
      const { reportSaved } = usePhiBuilderDraftStatusController({
        commandWorkspace: "navigation",
        effectiveArea: "public",
        effectiveNavKey: navKey,
        effectivePageKey: "a",
        state,
      });
      useEffect(() => {
        status.report = reportSaved;
      });
      return null;
    }
    const view = await act(async () => render(<Status navKey="public:header" />));
    const lateReport = status.report;
    await act(async () => view.rerender(<Status navKey="public:footer" />));
    await act(async () => lateReport("draft", 3, { head: null }));
    stubs.signals.length = 0;
    // Any later change states the status again; it must still be the Footer's.
    await act(async () => phiBuilderHistory.record(
      createPhiBuilderHistoryContext({ workspace: "navigation", area: "public", navKey: "public:footer" }),
      { action: { key: "changeNavigation" }, before: {} as never, after: {} as never },
    ));

    expect(stubs.signals.at(-1)?.value).toMatchObject({ status: "unsaved", subject: "public:footer" });
  });
});

describe("the status of a Draft read", () => {
  it.each([
    [{ revisionId: null, submission: null }, "published"],
    [{ revisionId: 6, submission: null }, "draft"],
    [{ revisionId: 6, submission: { revisionId: 6 } }, "submitted"],
    [{ revisionId: 7, submission: { revisionId: 6 } }, "draft"],
    [{ revisionId: null, submission: { revisionId: 6 } }, "submitted"],
    [{ revisionId: 6 }, "error"],
    [{}, "error"],
  ])("reads %j as %s", async (body, expected) => {
    const read = vi.fn(async (url: string) => {
      const areas = new URL(url, "http://localhost").searchParams.get("areas")!.split(",");
      return new Response(JSON.stringify({
        areas: areas.map((area) => ({ area, version: 1, nextNodeSequence: 1, ...body })),
      }), { status: 200 });
    });
    vi.stubGlobal("fetch", read);
    stubs.signals.length = 0;
    function Status() {
      const state = usePhiDeveloperBuilderWorkspaceState();
      usePhiBuilderDraftStatusController({
        commandWorkspace: "modules",
        effectiveArea: "public",
        effectiveNavKey: "public:header",
        effectivePageKey: "a",
        state: { ...state, catalogHydrated: true },
      });
      return null;
    }
    await act(async () => render(<Status />));

    await vi.waitFor(() => expect(stubs.signals.at(-1)?.value).toMatchObject({ status: expected }));
    // Every Area's Module selection in one request.
    expect(read).toHaveBeenCalledTimes(1);
  });
});
