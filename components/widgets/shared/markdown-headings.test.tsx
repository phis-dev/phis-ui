import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The folds' Collapse is a chunk of its own; a stand-in draws each section's header where it would.
vi.mock("next/dynamic", () => ({
  default: () => ({ sections }: { sections?: { key: string; label: unknown }[] }) => (
    <div>{sections?.map((section) => <div key={section.key}>{section.label as never}</div>)}</div>
  ),
}));
vi.mock("../../runtime/runtime-signal-identity", () => ({ usePhiSignalEmitter: () => () => undefined }));
vi.mock("../../root/phi-config-provider", () => ({
  usePhiConfig: () => ({ token: { lineHeight: 1.5, fontSize: 16, marginSM: 12, margin: 16 } }),
}));

import { PhiMarkdownWidgetClient, type PhiMarkdownBlock } from "./markdown-body-client";

/*
 * The page's `h1` is the page frame's (CMS.md, "The page's heading"), so a text's headings stand under it:
 * `#` is an `h2` at the heading scale's first step, `#####` an `h6` at the last. An entry's text moves both
 * by its offset; folding and a table of contents keep reading the Markdown's own level.
 */

const heading = (level: 1 | 2 | 3 | 4 | 5, text: string, offset?: number): PhiMarkdownBlock => ({
  kind: "heading",
  id: text.toLowerCase(),
  level,
  inlines: [{ kind: "text", text }],
  ...(offset ? { offset } : {}),
});

function draw(
  blocks: PhiMarkdownBlock[],
  foldSections?: "independent" | "accordion",
  headingSize?: "normal" | "smaller" | "small",
) {
  return renderToStaticMarkup(
    <PhiMarkdownWidgetClient
      labels={{}}
      config={{ blocks, ...(foldSections ? { foldSections } : {}), ...(headingSize ? { headingSize } : {}) }}
    />,
  );
}

const opening = (html: string, id: string) => html.match(new RegExp(`<(h\\d)[^>]*id="${id}"[^>]*>`, "u"));

describe("Markdown headings under the page's h1", () => {
  it("draws # as an h2 at step 1, down to ##### as an h6 at step 5", () => {
    const html = draw([heading(1, "One"), heading(2, "Two"), heading(3, "Three"), heading(4, "Four"), heading(5, "Five")]);
    expect(html).not.toContain("<h1");
    expect(opening(html, "one")?.[1]).toBe("h2");
    expect(opening(html, "one")?.[0]).toContain("phi-typography--heading-1");
    expect(opening(html, "three")?.[1]).toBe("h4");
    expect(opening(html, "three")?.[0]).toContain("phi-typography--heading-3");
    expect(opening(html, "five")?.[1]).toBe("h6");
    expect(opening(html, "five")?.[0]).toContain("phi-typography--heading-5");
  });

  it("moves an entry's headings by its offset, element and step together, the element no further than h6", () => {
    const html = draw([heading(1, "Detail", 1), heading(1, "Listed", 2), heading(5, "Deep", 2)]);
    expect(opening(html, "detail")?.[1]).toBe("h2");
    expect(opening(html, "detail")?.[0]).toContain("phi-typography--heading-2");
    expect(opening(html, "listed")?.[1]).toBe("h3");
    expect(opening(html, "listed")?.[0]).toContain("phi-typography--heading-3");
    expect(opening(html, "deep")?.[1]).toBe("h6");
    expect(opening(html, "deep")?.[0]).toContain("phi-typography--heading-5");
  });

  it("still folds at ## as written, drawn as an h3", () => {
    const html = draw([heading(1, "Questions"), heading(2, "Where"), { kind: "paragraph", inlines: [{ kind: "text", text: "Here." }] }], "independent");
    expect(html).toContain("phi-markdown-folds");
    expect(opening(html, "where")?.[1]).toBe("h3");
    expect(opening(html, "where")?.[0]).toContain("phi-typography--heading-2");
    expect(opening(html, "questions")?.[1]).toBe("h2");
  });

  describe("headingSize", () => {
    const all = [heading(1, "One"), heading(2, "Two"), heading(3, "Three"), heading(5, "Five")];

    it("moves only the step, one smaller, the element and the cap at 5 kept", () => {
      const html = draw(all, undefined, "smaller");
      expect(opening(html, "one")?.[1]).toBe("h2");
      expect(opening(html, "one")?.[0]).toContain("phi-typography--heading-2");
      expect(opening(html, "three")?.[1]).toBe("h4");
      expect(opening(html, "three")?.[0]).toContain("phi-typography--heading-4");
      expect(opening(html, "five")?.[1]).toBe("h6");
      expect(opening(html, "five")?.[0]).toContain("phi-typography--heading-5");
    });

    it("moves two steps with small, capped at 5", () => {
      const html = draw(all, undefined, "small");
      expect(opening(html, "one")?.[0]).toContain("phi-typography--heading-3");
      expect(opening(html, "three")?.[0]).toContain("phi-typography--heading-5");
      expect(opening(html, "three")?.[1]).toBe("h4");
    });

    it("changes nothing for normal or none", () => {
      expect(draw(all, undefined, "normal")).toBe(draw(all));
    });

    it("adds to an entry's offset, still capped at 5", () => {
      const html = draw([heading(1, "Listed", 2), heading(3, "Deep", 2)], undefined, "smaller");
      expect(opening(html, "listed")?.[1]).toBe("h3");
      expect(opening(html, "listed")?.[0]).toContain("phi-typography--heading-4");
      expect(opening(html, "deep")?.[1]).toBe("h5");
      expect(opening(html, "deep")?.[0]).toContain("phi-typography--heading-5");
    });

    it("shifts folded questions and keeps folding at ##", () => {
      const blocks = [heading(1, "Questions"), heading(2, "Where"), { kind: "paragraph", inlines: [{ kind: "text", text: "Here." }] } as PhiMarkdownBlock];
      for (const fold of ["independent", "accordion"] as const) {
        const html = draw(blocks, fold, "smaller");
        expect(html).toContain("phi-markdown-folds");
        expect(opening(html, "where")?.[1]).toBe("h3");
        expect(opening(html, "where")?.[0]).toContain("phi-typography--heading-3");
        expect(opening(html, "questions")?.[0]).toContain("phi-typography--heading-2");
      }
    });
  });
});
