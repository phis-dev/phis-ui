import { describe, expect, it } from "vitest";

import { parsePhiCmsMarkdownWidgetConfig } from "./config";

/*
 * A Markdown text's translation context (TRANSLATIONS.md, "A translation context for a Markdown text"):
 * read strictly. The Markdown TOC and the search index take the config through this parser, so what it
 * keeps is what they ask the translation with.
 */
describe("a Markdown Widget's translationContext", () => {
  it("keeps a short sentence, trimmed", () => {
    expect(parsePhiCmsMarkdownWidgetConfig({ translationContext: "  PhiDossier product page " }).translationContext)
      .toBe("PhiDossier product page");
  });

  it("reads absent and empty as no context", () => {
    expect(parsePhiCmsMarkdownWidgetConfig({}).translationContext).toBeUndefined();
    expect(parsePhiCmsMarkdownWidgetConfig({ translationContext: null }).translationContext).toBeUndefined();
    expect(parsePhiCmsMarkdownWidgetConfig({ translationContext: "   " }).translationContext).toBeUndefined();
  });

  it("refuses a wrong type, a text too long and one that opens like a flag envelope", () => {
    expect(() => parsePhiCmsMarkdownWidgetConfig({ translationContext: 5 })).toThrow(/translationContext/);
    expect(() => parsePhiCmsMarkdownWidgetConfig({ translationContext: "x".repeat(97) })).toThrow(/at most 96/);
    expect(() => parsePhiCmsMarkdownWidgetConfig({ translationContext: "[html]Shop" })).toThrow(/square bracket/);
    expect(parsePhiCmsMarkdownWidgetConfig({ translationContext: "x".repeat(96) }).translationContext).toHaveLength(96);
  });
});

describe("a Markdown Widget's storedTranslationsOnly", () => {
  it("is kept as stated and absent by default", () => {
    expect(parsePhiCmsMarkdownWidgetConfig({ storedTranslationsOnly: true }).storedTranslationsOnly).toBe(true);
    expect(parsePhiCmsMarkdownWidgetConfig({ storedTranslationsOnly: false }).storedTranslationsOnly).toBe(false);
    expect(parsePhiCmsMarkdownWidgetConfig({}).storedTranslationsOnly).toBeUndefined();
  });

  it("refuses anything but true or false: a legal text must not be translated over a typo", () => {
    expect(() => parsePhiCmsMarkdownWidgetConfig({ storedTranslationsOnly: "true" })).toThrow(/storedTranslationsOnly/);
  });
});
