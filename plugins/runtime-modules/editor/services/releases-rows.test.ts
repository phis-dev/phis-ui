import { describe, expect, it } from "vitest";

import { createPhiPageReference } from "../../../../types/references";
import { buildPhiReleaseRows } from "./releases-rows";

const text = (contentId: number, submitted: boolean) => ({
  contentId, instanceId: `i${contentId}`, storage: "text", versionId: contentId * 10, submitted,
  preview: `Words ${contentId}`, writtenAt: "2026-12-23T10:00:00.000Z", writtenBy: { name: "Ada" },
});
const submitted = { revisionId: 7, submittedAt: "2026-12-23T11:00:00.000Z", submittedBy: { name: "Bo" } };

const page = {
  kind: "page", area: "public", path: "/a", pendingPath: "/b", ownerModuleId: null, presetKey: null,
  change: "update", draftAhead: true, emptyTexts: 2, texts: [text(1, true), text(2, false)], ...submitted,
};

describe("the Releases tree rows", () => {
  it("puts the texts of a submitted Page under it", () => {
    const rows = buildPhiReleaseRows([page], "Image");
    expect(rows.map((row) => [row.id, row.parentId, row.kind])).toEqual([
      ["page:7", null, "page"],
      ["page:7:text:1", "page:7", "text"],
      ["page:7:text:2", "page:7", "text"],
    ]);
    expect(rows[0]).toMatchObject({
      what: "/a → /b", by: "Bo", change: ["update", "ahead"], emptyTexts: 2,
    });
  });

  it("releases the submitted revision naming every listed text version and the pending path", () => {
    const [row] = buildPhiReleaseRows([page], "Image");
    expect(row!.publish).toEqual({
      path: "/api/site/cms/page/publish",
      method: "POST",
      body: {
        area: "public", path: "/a", revisionId: 7,
        texts: "submitted", confirmedVersionIds: [10, 20], pendingPath: "/b",
      },
    });
    expect(row!.reject).toEqual({
      path: "/api/site/cms/page/submit?area=public&path=%2Fa&revisionId=7",
      method: "DELETE",
    });
  });

  it("publishes a text alone, and sends back only a submitted one", () => {
    const [, first, second] = buildPhiReleaseRows([page], "Image");
    expect(first!.publish?.body).toEqual({ items: [{ contentId: 1, versionId: 10 }] });
    expect(first!.reject?.path).toBe("/api/site/editor/content/submit?contentId=1");
    expect(second!.rejectable).toBe(false);
    expect(second!.publishable).toBe(true);
  });

  it("releases a Module selection, a Navigation and a Theme by their own routes", () => {
    const rows = buildPhiReleaseRows([
      { kind: "area", area: "app", part: "modules", texts: [], ...submitted },
      { kind: "navigation", area: "public", key: "public:header", label: "Header", ...submitted },
      { kind: "theme", key: "default", label: null, ...submitted },
    ], "Image");
    expect(rows.map((row) => [row.kind, row.publish?.path])).toEqual([
      ["modules", "/api/site/cms/area/modules/publish"],
      ["navigation", "/api/site/cms/navigation/publish"],
      ["theme", "/api/site/cms/theme/publish"],
    ]);
    // Only while the listed revision is still the submitted one, which Core checks under its lock.
    expect(rows.map((row) => row.publish?.body)).toEqual([
      { area: "app", revisionId: 7, submitted: true },
      { key: "public:header", revisionId: 7, submitted: true },
      { key: "default", revisionId: 7, submitted: true },
    ]);
  });

  it("offers no act on a Shell submission that names no preset", () => {
    const [row] = buildPhiReleaseRows([
      { kind: "area", area: "app", part: "structure", ownerModuleId: null, presetKey: null, texts: [], ...submitted },
    ], "Image");
    expect([row!.publishable, row!.rejectable]).toEqual([false, false]);
  });

  it("links the Pages workspace from what stands on a Page or a shell", () => {
    const hrefs = (item: Record<string, unknown>) => buildPhiReleaseRows([item], "Image").map((row) => row.pageHref);
    expect(hrefs(page)).toEqual(Array(3).fill("/editor/phis/ui/pages?area=public&page=%2Fa"));
    expect(hrefs({ ...page, change: "delete", texts: [] })).toEqual([""]);
    expect(hrefs({ kind: "area", area: "app", part: "structure", texts: [], ...submitted }))
      .toEqual(["/editor/phis/ui/pages?area=app&page=chrome"]);
    expect(hrefs({ kind: "area", area: "app", part: "modules", ...submitted })).toEqual([""]);
    expect(hrefs({ kind: "content", contentId: 3, place: { scope: "page", area: "public", pageScopeId: 12 } }))
      .toEqual([`/editor/phis/ui/pages?area=public&page=${encodeURIComponent(
        createPhiPageReference({ kind: "site", pageScopeId: 12 }),
      )}`]);
    const modulePage = { ownerModuleId: "@phis/dev/modules/site", presetKey: "home" };
    const href = `/editor/phis/ui/pages?area=public&page=${encodeURIComponent(
      createPhiPageReference({ kind: "module", ...modulePage }),
    )}`;
    expect(hrefs({ ...page, ...modulePage, path: null, texts: [] })).toEqual([href]);
    expect(hrefs({ kind: "content", contentId: 3, place: { scope: "page", area: "public", pageScopeId: null, ...modulePage } }))
      .toEqual([href]);
    expect(hrefs({ kind: "content", contentId: 3, place: null })).toEqual([""]);
  });

  it("shows words without markup and names an image", () => {
    const what = (storage: string, preview: string) => buildPhiReleaseRows(
      [{ kind: "content", contentId: 3, storage, preview, place: null }],
      "Image",
    )[0]!.what;
    expect(what("html", "<p>Hello <b>you</b></p><a href=\"x…")).toBe("Hello you …");
    expect(what("asset", "4711")).toBe("Image");
    expect(what("text", "a <b> c")).toBe("a <b> c");
  });
});
