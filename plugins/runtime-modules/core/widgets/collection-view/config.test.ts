import { describe, expect, it } from "vitest";

import { collectPhiConfigTexts } from "../../../../../helpers/config-text-fields";
import { isPhiConfigError } from "../../../../../components/widgets/config/strict-config-reader";
import { createPhiPageReference } from "../../../../../types/references";
import {
  PHI_COLLECTION_VIEW_LEADING_CARDS_MAX,
  PHI_COLLECTION_VIEW_WIDGET_DEFINITION,
} from "./config";

function parse(leadingCards: unknown) {
  return PHI_COLLECTION_VIEW_WIDGET_DEFINITION.parseConfig({
    presentation: { mode: "grid", card: { body: "plan", title: "title" }, leadingCards },
    features: { tools: { mode: "self-contained" } },
  });
}

function parseError(leadingCards: unknown) {
  try {
    parse(leadingCards);
  } catch (error) {
    if (isPhiConfigError(error)) return error;
    throw error;
  }
  throw new Error("expected a PhiConfigError");
}

const FREE = {
  key: "free",
  title: "PhiVision AI Free",
  price: "Free",
  priceDescription: "No account needed",
  features: [{ text: "Live preview", state: "included" }, { text: "Export", state: "excluded" }, { text: "Note", state: "neutral", level: 2 }],
};

describe("leading cards (presentation.leadingCards)", () => {
  it("reads the cards in the card's own words, in their order", () => {
    const docs = createPhiPageReference({ kind: "site", pageScopeId: 7 });
    const config = parse([
      FREE,
      { key: "trial", title: "Trial", highlight: true, linkTarget: { kind: "page", reference: docs }, actionLabel: "Docs", actionLinkTarget: { kind: "external", href: "https://example.org" } },
    ]);
    expect(config.presentation.leadingCards).toEqual([
      {
        key: "free",
        title: "PhiVision AI Free",
        price: "Free",
        priceDescription: "No account needed",
        features: [{ text: "Live preview", state: "included" }, { text: "Export", state: "excluded" }, { text: "Note", level: 2 }],
      },
      {
        key: "trial",
        title: "Trial",
        highlight: true,
        linkTarget: { kind: "page", reference: docs },
        actionLabel: "Docs",
        actionLinkTarget: { kind: "external", href: "https://example.org" },
      },
    ]);
  });

  it("is absent where the config states none or an empty list", () => {
    expect(parse(undefined).presentation.leadingCards).toBeUndefined();
    expect(parse([]).presentation.leadingCards).toBeUndefined();
  });

  it("refuses what it cannot read, naming the place", () => {
    expect(parseError({ key: "free" }).path).toBe("presentation.leadingCards");
    expect(parseError(["free"]).path).toBe("presentation.leadingCards[0]");
    expect(parseError([{ title: "No key" }]).path).toBe("presentation.leadingCards[0].key");
    expect(parseError([{ key: "free", title: 3 }]).path).toBe("presentation.leadingCards[0].title");
    expect(parseError([{ key: "free", highlight: "yes" }]).path).toBe("presentation.leadingCards[0].highlight");
    expect(parseError([{ key: "free", linkTarget: "/en/free" }]).path).toBe("presentation.leadingCards[0].linkTarget");
    expect(parseError([{ key: "free", features: "Live preview" }]).path).toBe("presentation.leadingCards[0].features");
    expect(parseError([{ key: "free", features: [{ state: "included" }] }]).path).toBe("presentation.leadingCards[0].features[0].text");
    expect(parseError([{ key: "free", features: [{ text: "x", state: "maybe" }] }]).path).toBe("presentation.leadingCards[0].features[0].state");
    expect(parseError([{ key: "free", features: [{ text: "Up to %1 users", values: ["5"] }] }]).path)
      .toBe("presentation.leadingCards[0].features[0].values");
    expect(parseError([{ key: "a" }, { key: "a" }]).path).toBe("presentation.leadingCards[1].key");
  });

  it("takes at most as many cards as the View draws", () => {
    const cards = (count: number) => Array.from({ length: count }, (_, index) => ({ key: `card-${index}` }));
    expect(parse(cards(PHI_COLLECTION_VIEW_LEADING_CARDS_MAX)).presentation.leadingCards).toHaveLength(PHI_COLLECTION_VIEW_LEADING_CARDS_MAX);
    expect(parseError(cards(PHI_COLLECTION_VIEW_LEADING_CARDS_MAX + 1)).path).toBe("presentation.leadingCards");
  });

  it("hands every word of a leading card to the renderer's translation, and nothing it works with", () => {
    const texts = collectPhiConfigTexts(PHI_COLLECTION_VIEW_WIDGET_DEFINITION.fields, {
      presentation: {
        leadingCards: [{
          key: "free",
          eyebrow: "Start",
          title: "PhiVision AI Free",
          subtitle: "For everyone",
          description: "Try it.",
          meta: "No card",
          imageUrl: "/media/free.png",
          icon: "antd:gift-outlined",
          value: "0",
          badge: "New",
          price: "Free",
          pricePeriod: "forever",
          priceYearly: "Free",
          pricePeriodYearly: "per year",
          priceReference: "CHF 9",
          priceDescription: "No account needed",
          priceDescriptionYearly: "Still free",
          actionLabel: "Download",
          features: [{ text: "Live preview", state: "included" }],
        }],
      },
    });
    expect(texts.map((text) => `${text.path.join(".")}:${text.register}`)).toEqual([
      "presentation.leadingCards.0.eyebrow:label",
      "presentation.leadingCards.0.title:label",
      "presentation.leadingCards.0.subtitle:label",
      "presentation.leadingCards.0.description:message",
      "presentation.leadingCards.0.meta:label",
      "presentation.leadingCards.0.badge:label",
      "presentation.leadingCards.0.price:label",
      "presentation.leadingCards.0.pricePeriod:label",
      "presentation.leadingCards.0.priceYearly:label",
      "presentation.leadingCards.0.pricePeriodYearly:label",
      "presentation.leadingCards.0.priceReference:label",
      "presentation.leadingCards.0.priceDescription:message",
      "presentation.leadingCards.0.priceDescriptionYearly:message",
      "presentation.leadingCards.0.features.0.text:message",
      "presentation.leadingCards.0.actionLabel:label",
    ]);
  });
});

describe("a Collection View's tools", () => {
  const read = (features: Record<string, unknown>) =>
    PHI_COLLECTION_VIEW_WIDGET_DEFINITION.parseConfig({ features });

  it("are refused when stated wrong rather than replaced by a default", () => {
    expect(() => read({ filters: [{ key: 5 }] })).toThrow(/features\.filters\[0\]\.key/u);
    expect(() => read({ filters: [{ key: "kind", control: "dropdown" }] })).toThrow(/filters\[0\]\.control/u);
    expect(() => read({ actions: { toolbar: [{ key: "add", mode: "loud" }] } })).toThrow(/toolbar\[0\]\.mode/u);
    expect(read({ filters: [{ key: "kind" }] }).features.filters).toMatchObject([{ control: "select", actions: [] }]);
  });

  it("reads what the Inspector writes, with defaults and cleared entries", () => {
    const parsed = read({
      filters: [
        { key: "filter", control: "select" },
        // A cleared Key is removed from the entry.
        { control: "select" },
        { key: "kind", control: "multi-select", actions: [{ key: "action", display: "icon", mode: "normal" }, { mode: "normal" }] },
      ],
      actions: { toolbar: [{ key: "", display: "icon" }] },
    });
    expect(parsed.features.filters).toMatchObject([{ key: "filter" }, { key: "kind", actions: [{ key: "action" }] }]);
    expect(parsed.features.filters?.[1]?.actions).toHaveLength(1);
    expect(parsed.features.actions?.toolbar).toEqual([]);
  });
});
