import { describe, expect, it, vi } from "vitest";

/*
 * A lookup reads a `viewer` record with the cookies it was given and no others (owner, 2026-12-13): the
 * search index and the sitemap ask with none, so a Page about such a record is no Page for them, and its
 * Provider is never asked -- whoever's request happened to start the run.
 */

vi.mock("server-only", () => ({}));
vi.mock("./phi-runtime", () => ({
  phiRuntime: () => ({ apiBaseUrl: "http://core.test", internalToken: "token", siteKey: "site" }),
}));
const { getPhiExactSiteArea, areaLoads } = vi.hoisted(() => ({
  getPhiExactSiteArea: vi.fn(),
  areaLoads: [] as unknown[],
}));
vi.mock("./cms", () => ({ getPhiCmsPage: vi.fn(), getPhiExactSiteArea }));
const { appRuntime, registry, resolve } = vi.hoisted(() => {
  const resolve = vi.fn(async () => ({ name: "Chair" }));
  return {
    appRuntime: {
      site: { key: "site" },
      locale: { current: "en" },
      area: "app",
      viewer: { access: "authenticated", roleClaims: [], groupClaims: [], authorizationRevision: 0 },
    },
    resolve,
    registry: {
      recordProviderLoadersByKey: new Map([["@acme/shop/records/account-product" as const, async () => resolve]]),
      recordDeclarationsByKey: new Map([["@acme/shop/records/account-product" as const, { audience: "viewer" as const, fields: [] }]]),
    },
  };
});
vi.mock("./runtime", () => ({ buildPhiBlockRuntime: () => appRuntime }));
/*
 * The resolution stands in for itself where it matters here: an address about the record, which is no
 * Page where the record is missing -- what `resolvePhiCmsRequest` does with a lookup's page record.
 */
vi.mock("./cms-request", async () => {
  const { resolvePhiRecordSource } = await import("./record-source");
  return {
    resolvePhiCmsRequest: async (args: { loadCmsArea: (path: string, request: object) => Promise<unknown> }) => {
      areaLoads.push(await args.loadCmsArea("/app", { sourcePreset: null, stage: "live" }));
      const source = await resolvePhiRecordSource({
        registry,
        runtime: appRuntime as never,
        binding: { providerKey: "@acme/shop/records/account-product", params: { slug: "chair" } },
      });
      return source.status === "missing" ? null : { source };
    },
  };
});

import { resolvePhiCmsLookup } from "./cms-lookup";
import type { PhiCmsSiteBridge } from "../types/cms-plugins";
import type { PhiSiteRequestContext } from "../types/site-request-context";

const bridge = {
  runtime: { siteKey: "site", apiBaseUrl: "http://core.test", internalToken: "token" },
  runtimeModuleCatalog: new Map(),
} as unknown as PhiCmsSiteBridge;
const lookup = (cookieHeader: string) => resolvePhiCmsLookup({
  bridge,
  area: "app",
  locale: "en",
  path: "/app/acme/products/chair",
  cookieHeader,
  requestContext: {} as PhiSiteRequestContext,
});

describe("resolvePhiCmsLookup and viewer records", () => {
  it("finds no Page about a viewer record for a lookup without cookies, and asks no Provider", async () => {
    expect(await lookup("")).toBeNull();
    expect(resolve).not.toHaveBeenCalled();
  });

  it("takes the Area read its caller holds instead of asking again", async () => {
    const storedArea = { areaMask: 2, modules: null, structure: null };
    areaLoads.length = 0;
    await resolvePhiCmsLookup({
      bridge,
      area: "app",
      locale: "en",
      path: "/app",
      cookieHeader: "",
      requestContext: {} as PhiSiteRequestContext,
      storedArea,
    });

    expect(areaLoads).toEqual([storedArea]);
    expect(getPhiExactSiteArea).not.toHaveBeenCalled();
  });

  it("reads the viewer record with the lookup's own cookies", async () => {
    expect(await lookup("sid=1")).toEqual({ source: { status: "ok", record: { name: "Chair" } } });
    expect(resolve).toHaveBeenCalledWith({ slug: "chair" }, expect.objectContaining({ viewer: { cookieHeader: "sid=1" } }));
  });
});
