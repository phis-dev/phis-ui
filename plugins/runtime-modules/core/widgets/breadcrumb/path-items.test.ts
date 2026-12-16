import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildPhiBreadcrumbItems, buildPhiBreadcrumbPathItems } from "./client";
import { PHI_BREADCRUMB_WIDGET_DEFINITION } from "./config";
import { listPhiBreadcrumbFolderPaths } from "./server";

describe("breadcrumb path segments", () => {
  it("names the folders a Page lies in, not the Page itself", () => {
    expect(listPhiBreadcrumbFolderPaths("/docs/guides/a")).toEqual(["/docs", "/docs/guides"]);
    expect(listPhiBreadcrumbFolderPaths("/a")).toEqual([]);
  });

  it("links exactly the folders that lead to a Page, keeping the visitor's prefix", () => {
    const items = buildPhiBreadcrumbPathItems("/de/app/docs/guides/a", "/docs/guides/a", ["/docs"]);
    expect(items).toEqual([
      { key: "/docs", title: "docs", href: "/de/app/docs" },
      { key: "/docs/guides", title: "guides" },
      { key: "/docs/guides/a", title: "a" },
    ]);
  });

  it("links nothing when the address does not end with the Page path", () => {
    const items = buildPhiBreadcrumbPathItems("/elsewhere", "/docs/a", ["/docs"]);
    expect(items.every((item) => !("href" in item))).toBe(true);
  });

  it("puts the record's title on the last item only, keeping the folders and their links", () => {
    const items = buildPhiBreadcrumbPathItems("/de/app/docs/chair", "/docs/chair", ["/docs"], "  The Chair ");
    expect(items).toEqual([
      { key: "/docs", title: "docs", href: "/de/app/docs" },
      { key: "/docs/chair", title: "The Chair" },
    ]);
  });

  it("keeps the segment where the title is empty or absent", () => {
    for (const title of [undefined, null, "", "   "]) {
      expect(buildPhiBreadcrumbPathItems("/docs/chair%20x", "/docs/chair%20x", [], title).at(-1))
        .toEqual({ key: "/docs/chair%20x", title: "chair x" });
    }
  });
});

describe("breadcrumb showCurrent", () => {
  const runtime = { site: { key: "s", name: "Shop" }, area: "public" } as never;
  const titles = (config: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    buildPhiBreadcrumbItems({ config: config as never, runtime, pathname: "/shop/p/chair", pagePath: "/shop/p/chair", ...extra }).map((item) => item.title);

  it("keeps the last step by default and drops it with false, for the Page's path", () => {
    expect(titles({}, { pageTitle: "The Chair" })).toEqual(["Shop", "public", "shop", "p", "The Chair"]);
    expect(titles({ showCurrent: true })).toEqual(["Shop", "public", "shop", "p", "chair"]);
    expect(titles({ showCurrent: false }, { pageTitle: "The Chair" })).toEqual(["Shop", "public", "shop", "p"]);
  });

  it("drops the last step of a Provider's trail and leaves the head alone when nothing follows", () => {
    const trail = [{ label: "Shop", href: "/shop" }, { label: "Audio", href: null }];
    expect(titles({ source: "provider", showCurrent: false }, { trail })).toEqual(["Shop", "public", "Shop"]);
    expect(titles({ source: "provider", showCurrent: false }, { trail: [] })).toEqual(["Shop", "public"]);
    expect(titles({ showCurrent: false, showPath: false })).toEqual(["Shop", "public"]);
  });

  it("drops a fixed pathLabel too", () => {
    expect(titles({ showCurrent: false, pathLabel: "Here" })).toEqual(["Shop", "public"]);
  });
});

describe("breadcrumb showCurrent config", () => {
  it("reads true by default, takes a boolean and fails on any other type", () => {
    expect(PHI_BREADCRUMB_WIDGET_DEFINITION.parseConfig({}).showCurrent).toBe(true);
    expect(PHI_BREADCRUMB_WIDGET_DEFINITION.parseConfig({ showCurrent: false }).showCurrent).toBe(false);
    expect(() => PHI_BREADCRUMB_WIDGET_DEFINITION.parseConfig({ showCurrent: "no" })).toThrow();
  });
});
