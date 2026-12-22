import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./internal-reference-resolver.server", () => ({ resolvePhiWidgetInternalReferences: vi.fn() }));

const { resolvePhiHtmlReferences } = await import("./html-internal-references.server");

describe("links in a fetched HTML document", () => {
  it("keeps only the schemes a fetched document may carry", async () => {
    const html = await resolvePhiHtmlReferences({
      html: '<a href="guide">g</a><a href="javascript:alert(1)">j</a><a href="data:text/html,x">d</a>' +
        '<a href="mailto:a@b.test">m</a>',
      sourceMode: "url",
      sourceUrl: "https://docs.test/a/index.html",
      runtime: {} as never,
    });

    expect(html).toBe('<a href="https://docs.test/a/guide">g</a>jd<a href="mailto:a@b.test">m</a>');
  });
});
