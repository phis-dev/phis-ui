import { describe, expect, it } from "vitest";

import { PhiCmsFlags } from "../constants/phi-cms";
import { readPhiTextTranslation, withPhiTextTranslation } from "./text-translation";

describe("how a node's own text is translated", () => {
  it("is read from its flags, NoTranslate first", () => {
    expect(readPhiTextTranslation(undefined)).toBe(true);
    expect(readPhiTextTranslation(PhiCmsFlags.SiteCustom)).toBe(true);
    expect(readPhiTextTranslation(PhiCmsFlags.StoredTranslationsOnly)).toBe("stored");
    expect(readPhiTextTranslation(PhiCmsFlags.NoTranslate)).toBe(false);
    expect(readPhiTextTranslation(PhiCmsFlags.NoTranslate | PhiCmsFlags.StoredTranslationsOnly)).toBe(false);
  });

  it("is written as one answer, the other bits kept", () => {
    for (const from of [true, "stored", false] as const) {
      const flags = withPhiTextTranslation(PhiCmsFlags.SiteCustom | PhiCmsFlags.MobileOnly, from);
      for (const to of [true, "stored", false] as const) {
        const next = withPhiTextTranslation(flags, to);
        expect(readPhiTextTranslation(next)).toBe(to);
        expect(next & (PhiCmsFlags.SiteCustom | PhiCmsFlags.MobileOnly)).toBe(PhiCmsFlags.SiteCustom | PhiCmsFlags.MobileOnly);
      }
    }
    expect(withPhiTextTranslation(PhiCmsFlags.StoredTranslationsOnly, true)).toBe(0);
  });
});
