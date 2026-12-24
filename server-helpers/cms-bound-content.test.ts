import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core", internalToken: "t" }),
}));
vi.mock("../gateway/site-content", () => ({ getBoundWidgetContents: vi.fn() }));

import { buildPhiCmsWidgetNamespacedTypeKey } from "../constants/cms-widget-types";
import { getBoundWidgetContents } from "../gateway/site-content";
import { applyPhiPresetTreesCurrentContent } from "./cms-bound-content";

const definition = {
  pluginKey: "test",
  typeKey: "picture",
  contentBinding: { storage: "asset", sourceField: "assetId" },
} as const;
const widgetType = buildPhiCmsWidgetNamespacedTypeKey(definition.pluginKey, definition.typeKey);
const catalog = new Map([["test", { widgets: [{ definition }] }]]) as never;

async function configWith(entry: { value: number | null; currentVersionId: number | null }) {
  vi.mocked(getBoundWidgetContents).mockResolvedValue([{
    instanceId: "i", contentId: 1, publishedVersionId: null, submittedVersionId: null, content: null, ...entry,
  }]);
  const [tree] = await applyPhiPresetTreesCurrentContent(
    [{ contentWidgets: [{ id: "i", widgetType, config: { assetId: 7 } }] as never[] }],
    { runtimeModuleCatalog: catalog, siteKey: "s", cookieHeader: "c" },
  );
  return (tree!.contentWidgets[0] as unknown as { config: Record<string, unknown> }).config;
}

describe("a preset picture's content in the Builder", () => {
  it("takes the preset's picture away where the content says no image", async () => {
    expect(await configWith({ value: null, currentVersionId: 3 })).toMatchObject({ assetId: null });
    expect(await configWith({ value: 9, currentVersionId: 3 })).toMatchObject({ assetId: 9 });
    expect(await configWith({ value: null, currentVersionId: null })).toMatchObject({ assetId: 7 });
  });
});
