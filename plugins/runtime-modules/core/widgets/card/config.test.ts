import { describe, expect, it } from "vitest";

import { resolvePhiBackgroundWidgetStyle } from "../../../../../components/widgets/config/background";
import { PHI_CARD_WIDGET_DEFINITION } from "./config";

const parse = (config: Record<string, unknown>) => PHI_CARD_WIDGET_DEFINITION.parseConfig(config);

describe("card image overlay", () => {
  it("reads an Overlay over the picture as a Background reads its own", () => {
    const overlay = {
      kind: "color",
      opacity: 0.6,
      ink: { kind: "gradient", direction: "180deg", stops: [{ color: "transparent", percent: 40 }, { color: "#161322", percent: 100 }] },
    };
    const parsed = parse({ imageOverlay: overlay });
    expect(parsed.imageOverlay).toEqual(overlay);
    expect(String(resolvePhiBackgroundWidgetStyle({ base: { kind: "none" }, overlay: parsed.imageOverlay }).backgroundImage)).not.toBe("");
  });

  it("states none where nothing readable is given", () => {
    expect(parse({}).imageOverlay).toBeUndefined();
    expect(parse({ imageOverlay: "dark" }).imageOverlay).toBeUndefined();
  });
});

describe("card icon", () => {
  it("reads a step of the icon size, and a value that is none falls back to absent", () => {
    expect(parse({ iconSize: "large" }).iconSize).toBe("large");
    expect(parse({ iconSize: "xlarge" }).iconSize).toBe("xlarge");
    expect(parse({ iconSize: "48" }).iconSize).toBeUndefined();
    expect(parse({}).iconSize).toBeUndefined();
  });

  it("keeps an explicit unframed icon and states nothing where nothing is given", () => {
    expect(parse({ iconFramed: false }).iconFramed).toBe(false);
    expect(parse({ iconFramed: true }).iconFramed).toBe(true);
    expect(parse({}).iconFramed).toBeUndefined();
    expect(parse({ iconFramed: "no" }).iconFramed).toBeUndefined();
  });
});

describe("card plan price description", () => {
  it("reads the line under the price and its yearly twin, and states nothing otherwise", () => {
    const parsed = parse({ body: "plan", priceDescription: "plus VAT", priceDescriptionYearly: "billed annually" });
    expect(parsed.priceDescription).toBe("plus VAT");
    expect(parsed.priceDescriptionYearly).toBe("billed annually");
    expect(parse({}).priceDescription).toBeUndefined();
    expect(parse({ priceDescription: 5 }).priceDescription).toBeUndefined();
  });

  it("names both lines for translation as messages", () => {
    const keys = PHI_CARD_WIDGET_DEFINITION.configTexts?.map((entry) => `${entry.key}:${entry.register}`) ?? [];
    expect(keys).toContain("priceDescription:message");
    expect(keys).toContain("priceDescriptionYearly:message");
  });
});

describe("plan card reference price", () => {
  it("reads the price as it is written, and none that is no text", () => {
    expect(parse({ priceReference: "CHF 9" }).priceReference).toBe("CHF 9");
    expect(parse({ priceReference: 9 }).priceReference).toBeUndefined();
    expect(parse({}).priceReference).toBeUndefined();
  });
});
