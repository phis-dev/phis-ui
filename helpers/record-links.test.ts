import { describe, expect, it } from "vitest";

import { resolvePhiLinkHref } from "./link-target";
import {
  collectPhiRecordPageTargets,
  isPhiSamePageHref,
  resolvePhiRecordLink,
} from "./record-links";
import { createPhiPageReference, type PhiResolvedLinkTargets } from "../types/references";

const DOCS = createPhiPageReference({ kind: "site", pageScopeId: 7 });
const GONE = createPhiPageReference({ kind: "site", pageScopeId: 8 });

describe("a row's link value", () => {
  // The render's own answer, as `links` hands it to a Widget on the server.
  const links: PhiResolvedLinkTargets = new Map([[DOCS, "/en/docs"]]);
  const onServer = (value: unknown) => resolvePhiRecordLink(value, (target) => resolvePhiLinkHref(target, links));

  it("resolves a Page target with the render's links on the server, its fragment kept", () => {
    expect(onServer({ kind: "page", reference: DOCS, fragment: "download" })).toEqual({ href: "/en/docs#download", newTab: false, external: false });
  });

  it("draws an address as it stands, and an address elsewhere as its target says", () => {
    expect(onServer("/shop/products/a?plan=pro")).toEqual({ href: "/shop/products/a?plan=pro" });
    expect(onServer({ kind: "external", href: "https://example.org/x", newTab: true })).toEqual({ href: "https://example.org/x", newTab: true, external: true });
  });

  it("is no link for a Page that does not resolve, and for anything that names none", () => {
    expect(onServer({ kind: "page", reference: GONE })).toBeNull();
    for (const value of [undefined, null, "", "  ", 4, { kind: "page", reference: "not a reference" }, { kind: "external", href: "/relative" }]) {
      expect(onServer(value)).toBeNull();
    }
  });

  it("collects the Pages among the values, each once, for one question to the Site", () => {
    expect(collectPhiRecordPageTargets([
      { kind: "page", reference: DOCS }, "/x", { kind: "page", reference: DOCS }, { kind: "external", href: "https://example.org" },
      { kind: "page", reference: DOCS, fragment: "a" },
    ])).toEqual([{ kind: "page", reference: DOCS }, { kind: "page", reference: DOCS, fragment: "a" }]);
  });
});

describe("the same page", () => {
  it("is the same path, whatever the query and the fragment", () => {
    expect(isPhiSamePageHref("/en/webhosting", "/en/webhosting")).toBe(true);
    expect(isPhiSamePageHref("/en/webhosting/?plan=pro#top", "/en/webhosting")).toBe(true);
    expect(isPhiSamePageHref("#plans", "/en/webhosting")).toBe(true);
    expect(isPhiSamePageHref("https://phisys.test/en/webhosting?x=1", "/en/webhosting", "https://phisys.test")).toBe(true);
  });

  it("is not another path, nor the same path on another host", () => {
    expect(isPhiSamePageHref("/en/webhosting/docs", "/en/webhosting")).toBe(false);
    expect(isPhiSamePageHref("/de/webhosting", "/en/webhosting")).toBe(false);
    expect(isPhiSamePageHref("https://example.org/en/webhosting", "/en/webhosting", "https://phisys.test")).toBe(false);
  });
});
