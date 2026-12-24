import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { PhiCmsWidgetType } from "../../../../constants/cms-widget-types";
import { PHI_IMAGE_CONTENT_BINDING } from "../../../../components/widgets/config/image-content";
import type { PhiEditorContentState } from "./model";
import {
  buildPhiEditorPageTexts,
  listPhiEditorBoundWidgets,
  resolvePhiEditorPageValue,
  type PhiEditorPageEntry,
} from "./source.server";

const page = (value: string, path: string): PhiEditorPageEntry =>
  ({ value, path, address: path, published: true, ownerModuleId: null, presetKey: null, shipped: false });

describe("the Page the workspace opens", () => {
  const pages = [page("4", "/about"), page("9", "/")];

  it("is the one a link names, by scope id or by path", () => {
    expect(resolvePhiEditorPageValue("4", pages)).toBe("4");
    expect(resolvePhiEditorPageValue("/about", pages)).toBe("4");
    expect(resolvePhiEditorPageValue("chrome", pages)).toBe("chrome");
  });

  it("is none where the named Page is not in the Area", () => {
    expect(resolvePhiEditorPageValue("77", pages)).toBeNull();
    expect(resolvePhiEditorPageValue("/gone", pages)).toBeNull();
  });

  it("is the Area's root, else the header and footer, where nothing is named", () => {
    expect(resolvePhiEditorPageValue(null, pages)).toBe("9");
    expect(resolvePhiEditorPageValue(null, [])).toBe("chrome");
  });
});

describe("the picture of a URL Image with an asset id left in its config", () => {
  const binding = PHI_IMAGE_CONTENT_BINDING;
  const bindings = new Map([[PhiCmsWidgetType.Image as string, binding]]);

  function fields(
    config: Record<string, unknown>,
    contentBinding: unknown,
    state?: Partial<PhiEditorContentState>,
  ) {
    const widgets = listPhiEditorBoundWidgets({
      contentWidgets: [{ id: "i", widgetType: PhiCmsWidgetType.Image, config, contentBinding }],
    } as never, bindings);
    return buildPhiEditorPageTexts(widgets, new Map(state ? [["i", state as PhiEditorContentState]] : []))
      .map((text) => text.value);
  }

  const stale = { sourceKind: "url", assetId: 123 };

  it("is an empty field without content, and the content's where there is some", () => {
    for (const contentBinding of [binding, undefined]) {
      expect(fields(stale, contentBinding)).toEqual([null]);
      expect(fields(stale, contentBinding, { currentVersionId: 1, value: 456 })).toEqual([456]);
      expect(fields(stale, contentBinding, { currentVersionId: 1, value: null })).toEqual([null]);
    }
    expect(fields({ sourceKind: "asset", assetId: 123 }, binding)).toEqual([123]);
  });

  it("is no field in a stored tree that keeps no content for it", () => {
    expect(fields(stale, null, { currentVersionId: 1, value: 123 })).toEqual([]);
    expect(fields({ sourceKind: "asset", assetId: 123 }, null)).toEqual([123]);
  });
});
