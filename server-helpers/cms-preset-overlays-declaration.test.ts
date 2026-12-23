import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * A route preset that holds Overlays and does not declare them loses them beside a stored Page. A
 * development build instantiates it there all the same, and the compiler refuses it.
 */

vi.mock("server-only", () => ({}));
const { instantiate } = vi.hoisted(() => ({
  instantiate: vi.fn(async () => {
    throw new Error("refused");
  }),
}));
vi.mock("../plugins/runtime-modules/descriptor-compiler", () => ({
  compilePhiCmsActiveRouteTable: () => ({}),
  instantiatePhiCmsRoutePreset: instantiate,
  normalizePhiCmsRoutePath: (path: string) => path,
  resolvePhiCmsAreaShellPresetBinding: () => ({
    descriptor: { ownerModuleId: "@acme/shop/modules/shop", presetKey: "shell", area: "public", settings: {} },
  }),
  resolvePhiCmsDescriptorCatalog: () => ({
    areaDefinitions: new Map([["public", { baseModuleId: "@acme/shop/modules/shop" }]]),
  }),
  resolvePhiCmsModuleNavigationFolderTargets: () => new Map(),
  resolvePhiCmsRoutePreset: () => ({
    descriptor: { ownerModuleId: "@acme/shop/modules/shop", presetKey: "offers", area: "public" },
    params: {},
  }),
}));
vi.mock("./runtime", () => ({
  buildPhiBlockRuntime: () => ({ site: { key: "site", id: 1 }, locale: { current: "en" }, viewer: {} }),
  loadPhiSiteRequestContext: vi.fn(),
}));
vi.mock("./cms-review", () => ({
  resolvePhiCmsThemeReviewRequestContext: async (input: { requestContext: unknown }) => input.requestContext,
}));
vi.mock("./request-runtime", () => ({
  maybeGetPhiRequestRuntime: () => null,
  setPhiRequestNavigationContext: vi.fn(),
  setPhiRequestRuntime: vi.fn(),
  setPhiRequestViewerCookieHeader: vi.fn(),
}));
vi.mock("./cms-area", () => ({ buildPhiLocalCmsAreaPayload: async () => null }));
vi.mock("./auth-ui-provider", () => ({ resolvePhiAuthUiRuntimeProjection: () => null }));

import type { PhiRuntimeModuleCatalog } from "../types/cms-plugins";
import { resolvePhiCmsRequest } from "./cms-request";

const resolveStoredPage = () => resolvePhiCmsRequest({
  siteKey: "site",
  locale: "en",
  area: "public",
  path: "/offers",
  cookieHeader: "",
  requestContext: { site: { id: 1 }, serverCapabilities: null } as never,
  loadCmsArea: async () => null,
  loadResolvedCmsPage: async () => ({
    areaMask: 1,
    path: "/offers",
    sourcePreset: { ownerModuleId: "@acme/shop/modules/shop", presetKey: "offers" },
    page: {} as never,
  }) as never,
  runtimeModuleCatalog: Object.assign(new Map(), {
    platformModuleId: "@acme/shop/modules/shop",
  }) as unknown as PhiRuntimeModuleCatalog,
});

describe("a stored Page of a route preset that declares no Overlays", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    instantiate.mockClear();
  });

  it("is checked against its preset in a development build", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await expect(resolveStoredPage()).rejects.toThrow("refused");
  });

  it("is shown as stored in a production build", async () => {
    vi.stubEnv("NODE_ENV", "production");
    // What follows the Page is not under test here.
    await resolveStoredPage().catch(() => undefined);
    expect(instantiate).not.toHaveBeenCalled();
  });
});
