import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../../../../components/widgets/helpers/internal-reference-resolver.server", () => ({
  resolvePhiPublicAssetReference: vi.fn(async ({ assetId }: { assetId: number }) => ({ id: assetId })),
}));
vi.mock("../../../../../components/runtime/runtime-module-render-client-manifest", () => ({
  PhiRuntimeModuleRenderClientHost: () => null,
}));
vi.mock("../../../../../components/widgets/label-sets/image", () => ({ getPhiImageWidgetLabels: async () => ({}) }));
vi.mock("../../../../../components/widgets/label-sets/runtime-options", () => ({
  buildPhiWidgetLabelTranslatorOptions: () => ({}),
}));
vi.mock("../../../../../server-helpers/translate", () => ({ trBulk: vi.fn(), trBulkForLocale: vi.fn() }));

import type { PhiCmsContentWidgetNode } from "../../../../../types";
import { normalizePhiImageWidgetConfig } from "./config";
import { PhiImageWidgetServer } from "./server";

type Shown = { componentProps: { config: Record<string, unknown>; resolvedAsset: { id: number } | null } };

async function show(config: Record<string, unknown>, assetId: number | null | undefined) {
  const element = await PhiImageWidgetServer({
    runtime: { locale: {}, site: {} } as never,
    config: normalizePhiImageWidgetConfig(config),
    widget: (assetId === undefined ? null : { resolvedContent: { assetId, textFields: {} } }) as unknown as PhiCmsContentWidgetNode,
  }) as ReactElement<Shown>;
  return element.props.componentProps;
}

describe("the picture a bound Image shows", () => {
  it("is its content's, for an Image set to an address it does not have as well", async () => {
    expect((await show({ sourceKind: "asset", assetId: 1 }, 2)).resolvedAsset).toEqual({ id: 2 });
    const filled = await show({ sourceKind: "url" }, 3);
    expect(filled.resolvedAsset).toEqual({ id: 3 });
    expect(filled.config).toMatchObject({ sourceKind: "asset", assetId: 3 });
  });

  it("never falls back to the config's once the content says no image", async () => {
    const cleared = await show({ sourceKind: "asset", assetId: 1 }, null);
    expect(cleared.resolvedAsset).toBeNull();
    expect(cleared.config.assetId).toBeUndefined();
  });

  it("is the config's without content, and the address of an Image that has one", async () => {
    expect((await show({ sourceKind: "asset", assetId: 1 }, undefined)).resolvedAsset).toEqual({ id: 1 });
    const address = await show({ sourceKind: "url", sourceUrl: "https://example.test/a.png" }, 4);
    expect(address.resolvedAsset).toBeNull();
    expect(address.config).toMatchObject({ sourceKind: "url", sourceUrl: "https://example.test/a.png" });
  });
});

describe("an asset id left in the config of a URL Image", () => {
  const stale = { sourceKind: "url", assetId: 123 };

  it("is no picture without content, and gives way to content", async () => {
    expect((await show(stale, undefined)).resolvedAsset).toBeNull();
    expect((await show(stale, 456)).resolvedAsset).toEqual({ id: 456 });
    expect((await show(stale, null)).resolvedAsset).toBeNull();
  });
});
