import { describe, expect, it, vi } from "vitest";

import { PhiCmsWidgetType } from "../../constants/cms-widget-types";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ toString: () => "" }) }));
vi.mock("../../server-helpers/request-locale", () => ({ resolvePhiRequestLocale: async () => "de" }));
const loadPhiResolvedCmsRequest = vi.hoisted(() => vi.fn());
vi.mock("../../server-helpers/cms-request", () => ({ loadPhiResolvedCmsRequest }));
vi.mock("./phi-cms-runtime-registry", () => ({
  resolvePhiCmsAreaRuntimeModuleScope: async () => ({ moduleSet: new Set() }),
  resolvePhiCmsTreeRuntimeRegistry: async () => ({
    uiProviderModuleIds: [],
    dataProviderDescriptorsByKey: new Map(),
    runtimeWidgetPluginsByType: new Map([[PhiCmsWidgetType.Result, { fields: [{ key: "title", type: "string", label: "Title" }] }]]),
  }),
}));
vi.mock("../runtime/runtime-module-client-use", () => ({ collectPhiRuntimeModuleClientUse: () => [] }));
vi.mock("../../server-helpers/translate", () => ({
  trGlobalBulkForLocale: vi.fn(async (_locale: string, msgs: string[]) => msgs.map((msg) => (msg === "Not found" ? "Nicht gefunden" : msg))),
  trBulkForLocale: vi.fn(async (_locale: string, msgs: string[]) => msgs),
}));

import { PhiCmsErrorPage } from "./phi-cms-error-page";
import { PhiCmsPageRenderer } from "./phi-cms-page-renderer";

/*
 * An error page's title is its code, and "404" names nothing a screen reader could announce: its `h1` says
 * what the result says happened, in the reader's language.
 */

const cmsBridge = { runtime: { siteKey: "site" } } as never;

function resolvedWith(contentWidgets: unknown[]) {
  return {
    page: { contentWidgets },
    runtime: { area: "public", locale: { current: "de" }, page: { title: "404" } },
    areaModules: [],
    serverCapabilities: {},
  };
}

/** The renderer element the page hands its tree to, found in what it returns. */
function findRenderer(node: unknown): { props: Record<string, unknown> } | null {
  if (!node || typeof node !== "object") return null;
  const element = node as { type?: unknown; props?: { children?: unknown } & Record<string, unknown> };
  if (element.type === PhiCmsPageRenderer) return element as { props: Record<string, unknown> };
  const children = element.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findRenderer(child);
    if (found) return found;
  }
  return null;
}

describe("an error page's h1", () => {
  it("is the result's title in the reader's language", async () => {
    loadPhiResolvedCmsRequest.mockResolvedValueOnce(resolvedWith([{
      id: "result",
      widgetType: PhiCmsWidgetType.Result,
      flags: 0,
      config: { textSource: "preset", code: "404", title: "Not found", subTitle: "This page could not be found." },
    }]));
    const page = await PhiCmsErrorPage({ code: 404, cmsBridge, area: "public" });
    expect(findRenderer(page)?.props.heading).toBe("Nicht gefunden");
  });

  it("leaves the Page's title to a Site's error page without a result", async () => {
    loadPhiResolvedCmsRequest.mockResolvedValueOnce(resolvedWith([]));
    const page = await PhiCmsErrorPage({ code: 404, cmsBridge, area: "public" });
    expect(findRenderer(page)?.props.heading).toBeNull();
  });
});
