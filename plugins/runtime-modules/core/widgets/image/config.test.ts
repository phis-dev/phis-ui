import { describe, expect, it } from "vitest";

import { PhiImageAssetVariantKey } from "../../../../../constants/media";
import {
  isPhiCmsWidgetContentUnpublished,
  resolvePhiCmsWidgetContentBindingForConfig,
} from "../../../../../helpers/cms-content-binding";
import { normalizePhiImageWidgetConfig, PHI_IMAGE_WIDGET_DEFINITION } from "./config";

const RESOLVED = {
  id: 1,
  type: 5,
  slug: "x",
  versionId: 2,
  assetId: null,
  status: 1,
  meta: {},
  textFields: {},
};
const NO_RECORD = { aboutRecord: false };

describe("the Image's variant", () => {
  it("is the Card variant for an Asset that names none", () => {
    expect(normalizePhiImageWidgetConfig({ sourceKind: "asset", assetId: 1 }).variantKey)
      .toBe(PhiImageAssetVariantKey.Card);
  });

  it("stays the original where the Inspector chose Original", () => {
    expect(normalizePhiImageWidgetConfig({ sourceKind: "asset", assetId: 1, variantKey: null }).variantKey)
      .toBeNull();
  });
});

describe("an Image set to an address it does not have", () => {
  it("reads an asset id left in its config as no picture", () => {
    const parsed = normalizePhiImageWidgetConfig({ sourceKind: "url", assetId: 123 });
    expect(parsed).toMatchObject({ sourceKind: "url" });
    expect(parsed).not.toHaveProperty("assetId");
  });
});

describe("an Image's content on the live Site", () => {
  const IMAGE_BINDING = PHI_IMAGE_WIDGET_DEFINITION.contentBinding;
  const applies = (config: Record<string, unknown>) =>
    resolvePhiCmsWidgetContentBindingForConfig(IMAGE_BINDING, config) !== null;

  it("is kept unless the Image shows an address of its own", () => {
    expect(applies({ sourceKind: "url" })).toBe(true);
    expect(applies({ sourceKind: "url", sourceUrl: " " })).toBe(true);
    expect(applies({ sourceKind: "asset", assetId: 1, sourceUrl: "https://example.test/a.png" })).toBe(true);
    expect(applies({ sourceKind: "url", sourceUrl: "https://example.test/a.png" })).toBe(false);
  });

  it("is nothing to show once it says no image, whatever the config still names", () => {
    const widget = { config: { sourceKind: "asset", assetId: 7 }, resolvedContent: { ...RESOLVED, assetId: null } };
    expect(isPhiCmsWidgetContentUnpublished(IMAGE_BINDING, widget, NO_RECORD)).toBe(true);
    expect(isPhiCmsWidgetContentUnpublished(IMAGE_BINDING, {
      ...widget, resolvedContent: { ...RESOLVED, assetId: 7 },
    }, NO_RECORD)).toBe(false);
  });

  it("draws an empty URL Image as it is in a tree that keeps no content for it, and nothing in one that does", () => {
    for (const config of [{ sourceKind: "url" }, { sourceKind: "url", assetId: 123 }]) {
      const widget = { config, resolvedContent: null };
      expect(isPhiCmsWidgetContentUnpublished(IMAGE_BINDING, { ...widget, contentBinding: null }, NO_RECORD)).toBe(false);
      expect(isPhiCmsWidgetContentUnpublished(IMAGE_BINDING, { ...widget, contentBinding: IMAGE_BINDING }, NO_RECORD))
        .toBe(true);
    }
  });
});
