import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

/**
 * What the door answers for the link targets of rows a browser loaded.
 *
 * Resolving the route, the Area's scope and the viewer is each contract's own business and is stood in for;
 * so is the resolver the render uses, which answers by reference. Left real: the target reader,
 * `resolvePhiLinkHref`, the reference collector and `canPhiViewerAccess` -- those are the rules.
 */

vi.mock("server-only", () => ({}));

const scope = vi.hoisted(() => ({
  viewer: { access: "anonymous" } as unknown,
  route: { area: "public", locale: "en", cmsPath: "/webhosting" } as { area: string; locale: string; cmsPath: string },
  resolved: new Map<string, string>() as Map<string, string> | null,
  navigation: [] as string[],
}));

vi.mock("../server-helpers/runtime", () => ({
  loadPhiSiteRequestContext: async () => ({ viewer: scope.viewer, serverCapabilities: 0 }),
  buildPhiBlockRuntime: () => ({ area: "public" }),
}));
vi.mock("../server-helpers/request-runtime", () => ({
  runWithPhiRequestRuntime: async (_runtime: unknown, run: () => unknown) => run(),
  setPhiRequestNavigationContext: (area: string) => {
    scope.navigation.push(area);
  },
}));
vi.mock("../server-helpers/cms", () => ({ getPhiExactSiteArea: async () => null }));
vi.mock("../server-helpers/cms-route", () => ({ resolveCmsRootRoute: async () => scope.route }));
vi.mock("../server-helpers/cms-request", () => ({
  resolvePhiAreaRouteScope: () => ({ activeModuleIds: new Set(), routeTable: { exactByPath: new Map() } }),
}));
vi.mock("../server-helpers/cms-link-targets", () => ({
  resolvePhiLinkTargetReferences: vi.fn(async () => scope.resolved),
}));
vi.mock("../plugins/runtime-modules/descriptor-compiler", () => ({
  resolvePhiCmsDescriptorCatalog: () => ({
    areaDefinitions: new Map([["public", { area: "public" }], ["admin", { area: "admin" }]]),
  }),
  resolvePhiCmsAreaBaseShellPresetBinding: () => ({ descriptor: {} }),
}));

import { createPhiPageReference } from "../types/references";
import { resolvePhiLinkTargetReferences } from "../server-helpers/cms-link-targets";
import type { PhiCmsSiteBridge } from "../types/cms-plugins";
import { buildPhiLinkTargetsRouteHandler, PHI_LINK_TARGETS_MAX } from "./link-targets-route";

const DOCS = createPhiPageReference({ kind: "site", pageScopeId: 7 });
const GONE = createPhiPageReference({ kind: "site", pageScopeId: 8 });
const bridge = {
  runtimeModuleCatalog: new Map(),
  runtime: { siteKey: "phisys", apiBaseUrl: "http://core.test", internalToken: "t" },
} as unknown as PhiCmsSiteBridge;
const loadAreaBridge = vi.fn(async () => bridge);
const POST = buildPhiLinkTargetsRouteHandler({ loadAreaBridge });

function ask(body: unknown) {
  return POST({
    url: "http://site.test/api/site/link-targets",
    headers: new Headers({ cookie: "phis_session=1" }),
    json: async () => body,
  } as unknown as NextRequest);
}

describe("POST /api/site/link-targets", () => {
  beforeEach(() => {
    scope.viewer = { access: "anonymous" };
    scope.route = { area: "public", locale: "en", cmsPath: "/webhosting" };
    scope.resolved = new Map([[DOCS, "/en/docs"]]);
    scope.navigation = [];
    vi.mocked(resolvePhiLinkTargetReferences).mockClear();
    loadAreaBridge.mockClear();
  });

  it("resolves each Page for the page's Area and language, in one go, and answers in the targets' order", async () => {
    const response = await ask({
      path: "/en/webhosting",
      targets: [
        { kind: "page", reference: DOCS, fragment: "download" },
        { kind: "external", href: "https://example.org/x", newTab: true },
        { kind: "page", reference: DOCS },
      ],
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      links: [
        { href: "/en/docs#download", newTab: false, external: false },
        { href: "https://example.org/x", newTab: true, external: true },
        { href: "/en/docs", newTab: false, external: false },
      ],
    });
    expect(loadAreaBridge).toHaveBeenCalledWith("public");
    // The Area's route table is set up for the resolver, as a render sets it up.
    expect(scope.navigation).toEqual(["public"]);
    expect(resolvePhiLinkTargetReferences).toHaveBeenCalledTimes(1);
    expect([...vi.mocked(resolvePhiLinkTargetReferences).mock.calls[0]![0].values()]).toEqual([{ reference: DOCS, area: null }]);
  });

  it("answers a Page that does not resolve, and a value that is no target, as no link", async () => {
    const response = await ask({ path: "/en/webhosting", targets: [{ kind: "page", reference: GONE }, "nonsense", { kind: "page", reference: DOCS }] });
    expect(await response.json()).toEqual({ links: [null, null, { href: "/en/docs", newTab: false, external: false }] });
  });

  it("resolves nothing for a viewer who may not enter the page's Area", async () => {
    scope.route = { area: "admin", locale: "en", cmsPath: "/admin/products" };
    const response = await ask({ path: "/admin/products", targets: [{ kind: "page", reference: DOCS }] });
    expect(await response.json()).toEqual({ links: [null] });
    expect(loadAreaBridge).toHaveBeenCalledWith("admin");
    expect(resolvePhiLinkTargetReferences).not.toHaveBeenCalled();
  });

  it("asks nothing where no target is a Page", async () => {
    const response = await ask({ path: "/en", targets: [{ kind: "external", href: "https://example.org" }] });
    expect(await response.json()).toEqual({ links: [{ href: "https://example.org", newTab: false, external: true }] });
    expect(loadAreaBridge).not.toHaveBeenCalled();
  });

  it("leaves every link out when the Site cannot be asked", async () => {
    scope.resolved = null;
    const response = await ask({ path: "/en/webhosting", targets: [{ kind: "page", reference: DOCS }] });
    expect(await response.json()).toEqual({ links: [null] });
  });

  it.each([
    ["an address elsewhere as the page", { path: "https://evil.test/en", targets: [] }],
    ["no list", { path: "/en" }],
    ["too many targets", { path: "/en", targets: Array.from({ length: PHI_LINK_TARGETS_MAX + 1 }, () => ({ kind: "page", reference: DOCS })) }],
    ["no body", null],
  ])("refuses %s", async (_name, body) => {
    expect((await ask(body)).status).toBe(400);
  });
});
