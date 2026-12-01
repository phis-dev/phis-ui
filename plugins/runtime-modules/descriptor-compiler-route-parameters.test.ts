import { describe, expect, it } from "vitest";

import type {
  PhiCmsCompiledDescriptorCatalog,
  PhiCmsRoutePresetDescriptor,
} from "../../types/cms-module-descriptors";
import type { PhiRuntimeModuleId } from "../../types";
import {
  compilePhiCmsActiveRouteTable,
  compilePhiCmsRoutePattern,
  refusePhiCmsRoutePatternConflicts,
  resolvePhiCmsRoutePreset,
} from "./descriptor-compiler";

/*
 * Several parameters per route (MODULES.md, "Descriptor identity and instantiation"): a fixed count of
 * whole-segment parameters, at most three, each named once; exact routes before routes with parameters,
 * more literal segments before fewer; two routes precedence cannot order are refused.
 */

const ACME = "@acme/shop/modules/shop" as const satisfies PhiRuntimeModuleId;
const OTHER = "@other/catalog/modules/catalog" as const satisfies PhiRuntimeModuleId;

function route(
  presetKey: string,
  path: string,
  overrides: Partial<PhiCmsRoutePresetDescriptor> = {},
): PhiCmsRoutePresetDescriptor {
  return {
    ownerModuleId: ACME,
    presetKey,
    presetVersion: 1,
    area: "public",
    path,
    title: presetKey,
    loadTree: async () => {
      throw new Error("A route-table test never loads a tree.");
    },
    ...overrides,
  };
}

function table(routes: readonly PhiCmsRoutePresetDescriptor[]) {
  const catalog = {
    areaDefinitions: new Map([["public", {
      area: "public",
      baseModuleId: ACME,
      shellPresetKey: "shell",
      shellProviders: "module" as const,
      accessPolicy: { access: "anyone" as const },
    }]]),
    routesByArea: new Map([["public", routes.map(compilePhiCmsRoutePattern)]]),
  } as unknown as PhiCmsCompiledDescriptorCatalog;
  return compilePhiCmsActiveRouteTable({ catalog, area: "public", activeModuleIds: new Set([ACME, OTHER]) });
}

describe("a route with several parameters", () => {
  it("names its parameters in path order, and none for an exact route", () => {
    expect(compilePhiCmsRoutePattern(route("l3", "/categories/:l1/:l2/:l3")).parameterNames).toEqual(["l1", "l2", "l3"]);
    expect(compilePhiCmsRoutePattern(route("cart", "/shop/cart")).parameterNames).toEqual([]);
  });

  it("matches two and three parameters and hands every one of them over", () => {
    const l2 = route("l2", "/categories/:l1/:l2");
    const l3 = route("l3", "/categories/:l1/:l2/:l3");
    const routes = table([route("l1", "/categories/:l1"), l2, l3]);
    expect(resolvePhiCmsRoutePreset(routes, "/categories/home/chairs")).toEqual({
      descriptor: l2,
      params: { l1: "home", l2: "chairs" },
    });
    expect(resolvePhiCmsRoutePreset(routes, "/categories/home/chairs/office")).toEqual({
      descriptor: l3,
      params: { l1: "home", l2: "chairs", l3: "office" },
    });
    expect(resolvePhiCmsRoutePreset(routes, "/categories/home/chairs/office/more")).toBeNull();
  });

  it("refuses a fourth parameter and a name given twice", () => {
    expect(() => compilePhiCmsRoutePattern(route("deep", "/a/:b/:c/:d/:e")))
      .toThrow(/at most 3 parameters, "\/a\/:b\/:c\/:d\/:e" has 4/u);
    expect(() => compilePhiCmsRoutePattern(route("twice", "/subscribe/:slug/:slug")))
      .toThrow(/route parameter ":slug" is named twice/u);
  });

  it("still refuses catch-alls, optional segments and regexes", () => {
    for (const path of ["/docs/*rest", "/docs/:slug?", "/docs/:id(\\d+)", "/docs/:slug/*"]) {
      expect(() => compilePhiCmsRoutePattern(route("bad", path))).toThrow(/invalid route segment/u);
    }
  });

  it("offers no Tour on a route with parameters", () => {
    const tour = { id: `${ACME}/categories`, version: 1, steps: [] } as never;
    expect(() => compilePhiCmsRoutePattern(route("tour", "/categories/:l1/:l2", { tour })))
      .toThrow(/a Tour is not offered on a route with a parameter/u);
  });

  it("lets a page record name several of the route's parameters, and none it lacks", () => {
    const pageRecord = { providerKey: `${ACME}/plans` as never, params: { product: "slug", plan: "plan" } };
    expect(() => compilePhiCmsRoutePattern(route("subscribe", "/subscribe/:slug/:plan", { pageRecord }))).not.toThrow();
    expect(() => compilePhiCmsRoutePattern(route("subscribe", "/subscribe/:slug", { pageRecord })))
      .toThrow(/page record's params must each name a parameter/u);
  });
});

describe("which route answers a path", () => {
  it("takes an exact route before one with parameters, whatever the order", () => {
    const cart = route("cart", "/shop/cart");
    const routes = table([route("product", "/shop/:slug"), cart]);
    expect(resolvePhiCmsRoutePreset(routes, "/shop/cart")?.descriptor).toBe(cart);
    expect(resolvePhiCmsRoutePreset(routes, "/shop/chair")?.params).toEqual({ slug: "chair" });
  });

  it("takes more literal segments before fewer, whatever the order", () => {
    const product = route("product", "/shop/p/:slug");
    const both = route("both", "/shop/:category/:slug");
    const routes = table([both, product]);
    expect(resolvePhiCmsRoutePreset(routes, "/shop/p/chair")).toEqual({ descriptor: product, params: { slug: "chair" } });
    expect(resolvePhiCmsRoutePreset(routes, "/shop/home/chair")).toEqual({
      descriptor: both,
      params: { category: "home", slug: "chair" },
    });
  });

  it("refuses two routes precedence cannot order, naming both Modules and routes", () => {
    const left = route("left", "/a/:x/b");
    const right = route("right", "/a/b/:y", { ownerModuleId: OTHER });
    expect(() => refusePhiCmsRoutePatternConflicts(new Map([["public", [left, right].map(compilePhiCmsRoutePattern)]])))
      .toThrow(
        /"\/a\/:x\/b" \(@acme\/shop\/modules\/shop\/left\) and "\/a\/b\/:y" \(@other\/catalog\/modules\/catalog\/right\) in Area "public" can answer the same path/u,
      );
    // The route table refuses the pair as well rather than drop one of them.
    expect(() => table([left, right])).toThrow(/compete for one address/u);
    expect(() => table([route("id", "/news/:id"), route("slug", "/news/:slug")])).toThrow(/compete for one address/u);
  });

  it("lets routes stand that can never answer the same path", () => {
    expect(() => refusePhiCmsRoutePatternConflicts(new Map([["public", [
      route("x", "/a/:x/b"),
      route("y", "/a/:y/c"),
      route("short", "/a/:x"),
      route("deeper", "/a/b/c/:z"),
      route("wide", "/a/:x/:y"),
    ].map(compilePhiCmsRoutePattern)]]))).not.toThrow();
  });
});
