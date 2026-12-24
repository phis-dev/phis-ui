import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => "c" }));
vi.mock("../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core", internalToken: "t" }),
}));
vi.mock("../../../gateway/site-content", () => ({ getBoundWidgetContents: vi.fn(async () => []) }));

import { PhiCmsWidgetType } from "../../../constants/cms-widget-types";
import { getBoundWidgetContents } from "../../../gateway/site-content";
import type { PhiBuilderPluginMeta } from "../../../types/builder";
import { createPhiDraftCmsInstanceId } from "../../../types/cms-instance-id";
import { PHI_IMAGE_CONTENT_BINDING as BINDING } from "../../../components/widgets/config/image-content";
import { readPhiMediaImageSourceConfig } from "../../../components/widgets/config/image-source-parser";
import type { PhiDeveloperBuilderRegionDraft } from "./developer-workspace-types";
import { applyPhiBuilderDraftImageContent } from "./draft-image-content.server";
import { serializePhiBuilderRootDraft } from "./persistence";

const META = new Map([[PhiCmsWidgetType.Image as string, {
  kind: "widget", contentBinding: BINDING,
} as unknown as Extract<PhiBuilderPluginMeta, { kind: "widget" }>]]);
const id = (sequence: number) => createPhiDraftCmsInstanceId({ domain: "page", draftRevisionId: 1, sequence });
const ROOT = id(1);
const WIDGET = id(2);
const STALE = { sourceKind: "url", assetId: 123 };

async function read(widget: Record<string, unknown>) {
  const tree = await applyPhiBuilderDraftImageContent({ site: { key: "s" } } as never, {
    contentWidgets: [{
      id: WIDGET, widgetType: PhiCmsWidgetType.Image, contentVersionId: null, ...widget,
    }] as never[],
  });
  return tree.contentWidgets[0] as unknown as Record<string, unknown>;
}

function save(widget: Record<string, unknown>) {
  const draft = {
    rootNode: {
      id: ROOT, widgetType: "root", slotIndex: 0, sortOrder: 0, config: {}, childLayouts: [],
      childWidgets: [widget],
    },
  } as unknown as PhiDeveloperBuilderRegionDraft;
  const saved = serializePhiBuilderRootDraft(draft, META).contentWidgets[0]!;
  return saved.config as Record<string, unknown>;
}

describe("a URL Image with an asset id left in its config, in the Builder", () => {
  it("shows none without content and states no asset on save", async () => {
    const widget = await read({ config: STALE, contentBinding: null });
    expect(widget.config).toEqual(STALE);
    expect(readPhiMediaImageSourceConfig(widget.config as never)).not.toHaveProperty("assetId");
    expect(save(widget)).toEqual({ sourceKind: "url" });
  });

  it("says no image over content left behind a tree that did not keep it", async () => {
    vi.mocked(getBoundWidgetContents).mockResolvedValueOnce([
      { instanceId: WIDGET, currentVersionId: 8 } as never,
    ]);
    const widget = await read({ config: STALE, contentBinding: null });
    expect(widget).toMatchObject({ config: STALE, contentVersionId: 8 });
    expect(save(widget)).toEqual({ sourceKind: "url", assetId: null });
  });

  it("shows its content and hands it back", async () => {
    const widget = await read({
      config: { sourceKind: "url", assetId: 456 }, contentBinding: BINDING,
      contentVersionId: 9, resolvedContent: { assetId: 456 },
    });
    expect(widget.config).toMatchObject({ sourceKind: "asset", assetId: 456 });
    expect(save(widget)).toMatchObject({ sourceKind: "asset", assetId: 456 });
  });

  it("keeps none where the content says no image", async () => {
    const widget = await read({
      config: STALE, contentBinding: BINDING, contentVersionId: 9, resolvedContent: { assetId: null },
    });
    expect(readPhiMediaImageSourceConfig(widget.config as never)).toEqual({ sourceKind: "url" });
    expect(save(widget)).toMatchObject({ assetId: null });
  });

  it("states no image once a picture is removed or switched to URL in the Canvas", () => {
    expect(save({ id: WIDGET, widgetType: PhiCmsWidgetType.Image, contentVersionId: 9, config: STALE }))
      .toEqual({ sourceKind: "url", assetId: null });
  });

  it("leaves an Asset Image as it is", async () => {
    const config = { sourceKind: "asset", assetId: 123 };
    const widget = await read({ config, contentBinding: null });
    expect(widget.config).toEqual(config);
    expect(save(widget)).toEqual(config);
  });
});
