import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * What a translated Markdown document asks for and what it draws from the answer: the units in the
 * format of `markdown-translation-unit.ts`, picture texts as plain text of their own, and the source
 * wherever an answer does not read back.
 */

vi.mock("server-only", () => ({}));
const answers = vi.hoisted(() => new Map<string, string>());
const trBulk = vi.hoisted(() => vi.fn(async (messages: string[], _ctx?: unknown, _format?: string) =>
  messages.map((message) => answers.get(message) ?? message)));
const trStoredBulkForLocale = vi.hoisted(() => vi.fn(async (_locale: unknown, messages: string[], _ctx?: unknown, _format?: string) =>
  messages.map((message) => answers.get(message) ?? null)));
vi.mock("../../../server-helpers/translate", () => ({ trBulk, trStoredBulkForLocale }));

import { resolveMarkdownRenderData } from "./markdown-render";

async function render(markdown: string) {
  const data = await resolveMarkdownRenderData({ sourceMode: "inline", markdown });
  if ("error" in data) throw new Error(data.error);
  return data.blocks;
}

beforeEach(() => {
  answers.clear();
  trBulk.mockClear();
  trStoredBulkForLocale.mockClear();
});

describe("a translated Markdown document", () => {
  it("sends each list item as plain HTML with its code out of the text", async () => {
    await render("- `GET /api/v1/site` reads the Site\n- `GET /api/v1/site/page` reads a **Page**");
    expect(trBulk.mock.calls[0]![0]).toEqual(["%1 reads the Site", "%1 reads a <b>Page</b>"]);
    expect(trBulk.mock.calls[0]![2]).toBe("html");
  });

  it("draws the answer by number, wherever the provider moved the tokens", async () => {
    answers.set('%1 reads a <a href="%2">Page</a>', '<a href="%2">Eine Seite</a> liest %1');
    const [paragraph] = await render("`GET /api/v1/site/page` reads a [Page](https://example.org/page)");
    expect(paragraph).toEqual({
      kind: "paragraph",
      inlines: [
        { kind: "link", href: "https://example.org/page", external: true, children: [{ kind: "text", text: "Eine Seite" }] },
        { kind: "text", text: " liest " },
        { kind: "inline_code", text: "GET /api/v1/site/page" },
      ],
    });
  });

  it("shows the source where an answer does not read back", async () => {
    answers.set('%1 reads a <a href="%2">Page</a>', '%1 liest eine <a href="%3">Seite</a>');
    const [paragraph] = await render("`GET` reads a [Page](https://example.org/page)");
    expect(JSON.stringify(paragraph)).toContain('"text":" reads a "');
  });

  it("translates a picture's alt text and title as plain text of their own", async () => {
    answers.set("Three sheets", "Drei Blätter");
    answers.set("Paper", "Papier");
    const [paragraph] = await render('![Three sheets](https://example.org/a.png "Paper")');
    // Nothing else is left to translate in the paragraph, so only the picture's texts are asked for.
    expect(trBulk).toHaveBeenCalledTimes(1);
    expect(trBulk.mock.calls[0]![0]).toEqual(["Three sheets", "Paper"]);
    expect(trBulk.mock.calls[0]![2]).toBe("text");
    expect(paragraph).toEqual({
      kind: "paragraph",
      inlines: [{ kind: "image", src: "https://example.org/a.png", alt: "Drei Blätter", title: "Papier" }],
    });
  });

  it("asks under no context of its own unless the config gives one", async () => {
    await render("Hello world");
    expect(trBulk.mock.calls[0]![1]).toBe(0);
  });

  it("sends every unit of the text under the context the config gives, picture texts too", async () => {
    const data = await resolveMarkdownRenderData({
      sourceMode: "inline",
      markdown: "Hello world\n\n![Three sheets](https://example.org/a.png)",
      translationContext: "  PhiDossier product page ",
    });
    expect("error" in data).toBe(false);
    expect(trBulk.mock.calls.map((call) => [call[2], call[1]])).toEqual([
      ["html", "PhiDossier product page"],
      ["text", "PhiDossier product page"],
    ]);
  });
});

describe("a document read only in stored translations", () => {
  const markdown = "## Liability\n\nWe are liable.\n\n![A forest](https://example.org/a.png)";
  const read = async (extra: Record<string, unknown> = {}) => {
    const data = await resolveMarkdownRenderData({ sourceMode: "inline", markdown, translate: "stored", ...extra });
    if ("error" in data) throw new Error(data.error);
    return data;
  };

  it("is drawn translated where the store holds every text, headings and pictures included", async () => {
    answers.set("Liability", "Haftung").set("We are liable.", "Wir haften.").set("A forest", "Ein Wald");
    const data = await read({ translationContext: "Terms" });
    expect(data.headings.map((heading) => heading.text)).toEqual(["Haftung"]);
    expect(JSON.stringify(data.blocks)).toContain("Wir haften.");
    expect(JSON.stringify(data.blocks)).toContain("Ein Wald");
    expect(trStoredBulkForLocale.mock.calls.map((call) => [call[3], call[2]])).toEqual([["html", "Terms"], ["text", "Terms"]]);
    expect(trBulk).not.toHaveBeenCalled();
  });

  it.each(["Liability", "We are liable.", "A forest"])("stands whole in its source language without a translation of %j", async (missing) => {
    answers.set("Liability", "Haftung").set("We are liable.", "Wir haften.").set("A forest", "Ein Wald");
    answers.delete(missing);
    const data = await read();
    expect(data.headings.map((heading) => heading.text)).toEqual(["Liability"]);
    const drawn = JSON.stringify(data.blocks);
    expect(drawn).toContain("We are liable.");
    expect(drawn).toContain("A forest");
    expect(drawn).not.toMatch(/Haftung|Wir haften|Ein Wald/);
    expect(trBulk).not.toHaveBeenCalled();
  });

  it("takes the eyebrow in as one of the document's texts, under no context of its own", async () => {
    answers.set("Liability", "Haftung").set("We are liable.", "Wir haften.").set("A forest", "Ein Wald");
    const missing = await read({ eyebrow: "Legal", translationContext: "Terms" });
    expect([missing.eyebrow, missing.headings[0]?.text]).toEqual(["Legal", "Liability"]);
    answers.set("Legal", "Rechtliches");
    const held = await read({ eyebrow: "Legal" });
    expect([held.eyebrow, held.headings[0]?.text]).toEqual(["Rechtliches", "Haftung"]);
    expect(trStoredBulkForLocale.mock.calls.filter((call) => call[1][0] === "Legal").map((call) => call[2])).toEqual([0, 0]);
  });

  it("asks nothing where the text is not translated at all", async () => {
    await read({ translate: false });
    expect(trStoredBulkForLocale).not.toHaveBeenCalled();
  });
});
