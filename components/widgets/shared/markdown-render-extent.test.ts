import { describe, expect, it, vi } from "vitest";

/*
 * A teaser is the first paragraph, and only the first paragraph is translated: a card under an entry must
 * not pay a provider for the paragraphs nobody is shown. The cut is the parser's -- a fence holding a
 * blank line is one block, not a paragraph break.
 */

vi.mock("server-only", () => ({}));
const trBulk = vi.hoisted(() => vi.fn(async (messages: string[]) => messages.map((message) => `[${message}]`)));
vi.mock("../../../server-helpers/translate", () => ({ trBulk }));

import { resolveMarkdownRenderData } from "./markdown-render";

const DOCUMENT = [
  "# A heading",
  "",
  "```",
  "code",
  "",
  "more code",
  "```",
  "",
  "The first paragraph.",
  "",
  "The second paragraph.",
].join("\n");

describe("resolveMarkdownRenderData extent", () => {
  it("translates only the first paragraph for a teaser", async () => {
    const data = await resolveMarkdownRenderData({ sourceMode: "inline", markdown: DOCUMENT, extent: "first-paragraph" });
    expect(trBulk).toHaveBeenCalledTimes(1);
    expect(trBulk.mock.calls[0]![0]).toEqual(["The first paragraph."]);
    expect("blocks" in data && data.blocks.map((block) => block.kind)).toEqual(["paragraph"]);
  });

  it("translates every block of the whole document", async () => {
    trBulk.mockClear();
    await resolveMarkdownRenderData({ sourceMode: "inline", markdown: DOCUMENT });
    expect(trBulk.mock.calls[0]![0]).toEqual(["A heading", "The first paragraph.", "The second paragraph."]);
  });
});

describe("resolveMarkdownRenderData headingOffset", () => {
  const headings = (data: Awaited<ReturnType<typeof resolveMarkdownRenderData>>) => "blocks" in data
    ? data.blocks.flatMap((block) => (block.kind === "heading" ? [[block.level, block.offset]] : []))
    : [];

  // The level stays the Markdown's own -- what folds and what a TOC lists; the offset rides beside it.
  it("keeps the Markdown's level and stamps an entry's offset beside it", async () => {
    const data = await resolveMarkdownRenderData({
      sourceMode: "inline",
      markdown: "# One\n\n## Two\n\n###### Six",
      headingOffset: 1,
    });
    expect(headings(data)).toEqual([[1, 1], [2, 1], [5, 1]]);
    expect("headings" in data && data.headings.map((heading) => heading.level)).toEqual([1, 2, 5]);
  });

  it("stamps no offset on a Markdown Widget's text", async () => {
    const data = await resolveMarkdownRenderData({ sourceMode: "inline", markdown: "# One\n\n## Two" });
    expect(headings(data)).toEqual([[1, undefined], [2, undefined]]);
  });
});
