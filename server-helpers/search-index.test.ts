import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * A run Core failed must not write a partial set under the full fingerprint: the next run would skip it.
 */

vi.mock("server-only", () => ({}));
const { lookup, put } = vi.hoisted(() => ({
  lookup: vi.fn(),
  put: vi.fn(async () => ({ dropped: 0, flags: 1, state: { documentCount: 1 } })),
}));
vi.mock("./cms-lookup", () => ({ resolvePhiCmsLookup: lookup }));
vi.mock("./cms", () => ({ getPhiExactSiteArea: vi.fn() }));
vi.mock("../gateway/site-search", () => ({
  fetchPhiSiteSearchIndexStates: vi.fn(async () => []),
  putPhiSiteSearchIndexSet: put,
}));
vi.mock("../gateway/site-area", () => ({
  getSiteAreaWithPublishedPages: vi.fn(async () => ({ area: { modules: null, structure: null }, publishedPages: [] })),
}));
vi.mock("../gateway/site-config", () => ({ getResolvedSiteConfig: vi.fn(async () => ({})) }));
vi.mock("../gateway/site-read-marker-listeners", () => ({ onPhiSiteReadMarker: vi.fn() }));
vi.mock("./runtime", () => ({
  loadPhiSiteRequestContext: vi.fn(async () => ({
    site: { availableLocales: [{ code: "en" }], defaultLocale: "en" },
    viewer: {},
    serverCapabilities: null,
  })),
}));
vi.mock("./cms-request", async () => {
  const { createPhiRuntimeModuleId } = await import("../constants/module-identity");
  const { PHI_SHARED_PACKAGE_NAME } = await import("../constants/package");
  return {
    resolvePhiAreaRouteScope: () => ({
      activeModuleIds: new Set([createPhiRuntimeModuleId(PHI_SHARED_PACKAGE_NAME, "search")]),
      routeTable: { exactByPath: new Map() },
      structure: null,
    }),
  };
});
vi.mock("../helpers/phi-seo", () => ({ collectPhiSitemapCandidates: () => [{ path: "/a" }] }));
vi.mock("../plugins/runtime-modules/descriptor-compiler", () => ({
  resolvePhiCmsAreaBaseShellPresetBinding: () => ({}),
  resolvePhiCmsDescriptorCatalog: () => ({}),
}));
vi.mock("../components/cms/phi-cms-runtime-registry", () => ({
  resolvePhiCmsAreaRuntimeModuleScope: vi.fn(async () => ({ moduleSet: { widgetDefinitionsByType: new Map() } })),
}));
vi.mock("../helpers/cms-access-policy", () => ({
  buildPhiRuntimeModuleAccessRegistry: () => ({}),
  filterPhiCmsRenderableTreeForViewer: vi.fn(),
}));
vi.mock("./site-build-id", () => ({ getPhiSiteBuildId: () => "build" }));
vi.mock("./request-runtime", () => ({ runWithPhiRequestRuntime: vi.fn() }));
vi.mock("./cms-widget-texts", () => ({ translatePhiWidgetConfigTexts: vi.fn() }));
vi.mock("../components/cms/phi-cms-page-redirect", () => ({ resolvePhiCmsPageRedirect: () => null }));

import { PhiCmsGatewayError } from "../gateway/errors";
import type { PhiCmsSiteBridge } from "../types/cms-plugins";
import { registerPhiSearchIndexArea } from "./search-index";

const bridge = {
  runtime: { siteKey: "site", apiBaseUrl: "http://core.test", internalToken: "token" },
  runtimeModuleCatalog: new Map(),
} as unknown as PhiCmsSiteBridge;

describe("the search index run", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "info").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("writes nothing while Core fails a Page, and writes on the retry", async () => {
    lookup.mockRejectedValueOnce(new PhiCmsGatewayError("down", 503)).mockResolvedValue(null);

    registerPhiSearchIndexArea("public", bridge);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(put).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(32_000);
    expect(put).toHaveBeenCalledTimes(1);
  });
});
