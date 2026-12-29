import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const trWidgetTexts = vi.hoisted(() => vi.fn(async (_locale: string, texts: readonly string[], ..._rest: unknown[]) =>
  texts.map((text) => (text === "Details" ? "Einzelheiten" : text))));
vi.mock("../../server-helpers/translate", () => ({ trWidgetTexts }));

import { PhiCmsFlags } from "../../constants/phi-cms";
import { createPhiLayoutOwnTextTranslator } from "./phi-cms-layout-renderer";

/*
 * A Collapsible's panel titles are text in its own config, translated the way a Widget's are: unless the
 * node's flags say they already read as they should, or may only be read in translations that exist. The renderer hands the Layout the
 * translator, because the Layout plugin is loaded in the browser too and translating is a server matter.
 */
const runtime = { locale: { current: "de" } };
const collapsible = { translatesOwnText: true as const };

describe("a Layout's own text", () => {
  it("is read in the reader's language, and kept where the catalogue has no answer", async () => {
    const translate = createPhiLayoutOwnTextTranslator(collapsible, { flags: 0 }, runtime);
    expect(await translate(["Details", "Notes", ""])).toEqual(["Einzelheiten", "Notes", ""]);
  });

  it("stays as written under NoTranslate", async () => {
    const translate = createPhiLayoutOwnTextTranslator(collapsible, { flags: PhiCmsFlags.NoTranslate }, runtime);
    expect(await translate(["Details"])).toEqual(["Details"]);
  });

  it("hands on that only stored translations may be used", async () => {
    const translate = createPhiLayoutOwnTextTranslator(collapsible, { flags: PhiCmsFlags.StoredTranslationsOnly }, runtime);
    await translate(["Details", "Notes"]);
    expect(trWidgetTexts).toHaveBeenLastCalledWith("de", ["Details", "Notes"], undefined, "stored");
  });

  it("stays as written for a Layout that does not translate its own text", async () => {
    const translate = createPhiLayoutOwnTextTranslator({}, { flags: 0 }, runtime);
    expect(await translate(["Details"])).toEqual(["Details"]);
  });
});
