import { describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

import { createPhiPresetCmsInstanceId } from "@phis/contracts/cms";

import { PhiCmsWidgetType } from "../constants/cms-widget-types";
import type { PhiCmsSiteBridge, PhiRuntimeModuleCatalog } from "../types/cms-plugins";
import { PhiConfigError } from "../components/widgets/config/strict-config-reader";
import {
  computePhisModulePackagesFingerprint,
  PHIS_SITE_TRANSFER_FORMAT,
  PHIS_SITE_TRANSFER_VERSION,
} from "@phis/contracts/site-transfer";

import type { PhiSiteAreaBridgeLoader } from "./site-area-bridges";
import { isPhiCmsImportPath, validatePhiCmsImport, validatePhiCmsStructureWrite } from "./site-cms-write-validation";

function definitionFor(widgetType: string, fields: unknown[] = []) {
  const cut = widgetType.lastIndexOf("/");
  return {
    definition: {
      pluginKey: widgetType.slice(0, cut),
      typeKey: widgetType.slice(cut + 1),
      fields,
      parseConfig: (config: Record<string, unknown>) => {
        if (config.broken) throw new Error("cannot read this config");
        return config;
      },
    },
  };
}

const orders = {
  resourceKey: "orders",
  title: "Orders",
  rowIdentityPath: "id",
  fields: [{ key: "id", title: "Order", type: "string" }],
  query: { pagination: "none" },
  actions: [{ key: "release", title: "Release", scope: "row" }],
};

const controllerType = "@acme/shop/modules/shop/controller/default";
const controllerDefinition = {
  defaultConfig: {},
  parseConfig: (config: Record<string, unknown>) => {
    if (config.broken) throw new PhiConfigError("broken", "nothing", config.broken);
    return config;
  },
};

const catalog = new Map<string, unknown>([["@acme/shop/modules/shop", {
  definition: { controllerType, dataProviders: [{ key: "acme/orders", kind: "table", resources: [orders] }] },
  load: async () => ({ controllerDefinition }),
  widgets: [
    definitionFor(PhiCmsWidgetType.Table),
    definitionFor(PhiCmsWidgetType.Record),
    definitionFor(PhiCmsWidgetType.Button, [{ key: "icon", type: "icon", label: "Icon" }]),
  ],
  layouts: [],
}]]) as unknown as PhiRuntimeModuleCatalog;

const loadAreaBridge = async () => ({ runtimeModuleCatalog: catalog }) as unknown as PhiCmsSiteBridge;

function write(widgets: readonly Record<string, unknown>[]) {
  return new Request("https://site.test/api/site/cms/page/draft", {
    method: "PUT",
    body: JSON.stringify({ area: "admin", tree: { contentWidgets: widgets } }),
  }) as unknown as NextRequest;
}

async function refusal(widgets: readonly Record<string, unknown>[]) {
  const response = await validatePhiCmsStructureWrite(write(widgets), loadAreaBridge);
  return response ? { status: response.status, body: await response.json() } : null;
}

/**
 * The Builder's save is where a config the live Widget no longer checks is stopped: a binding its
 * Provider does not declare, an icon nobody draws. The answer names the Widget and the cause.
 */
describe("a CMS structure write", () => {
  const source = { providerKey: "acme/orders", resourceKey: "orders" };
  const table = (config: Record<string, unknown>) => ({ id: "t1", widgetType: PhiCmsWidgetType.Table, config });

  it("goes through when every bound Widget holds and every icon is known", async () => {
    expect(await refusal([
      table({ source, presentation: { layout: { mode: "auto" }, columns: [{ key: "id", fieldKey: "id", title: "Order" }] }, features: { pagination: { enabled: false } } }),
      { id: "r1", widgetType: PhiCmsWidgetType.Record, config: { source, actions: [{ key: "release" }] } },
      { id: "b1", widgetType: PhiCmsWidgetType.Button, config: { icon: "plus" } },
    ])).toBeNull();
  });

  it("is refused for a Table bound to what its resource does not declare", async () => {
    expect(await refusal([
      table({ source, presentation: { layout: { mode: "auto" }, columns: [{ key: "total", fieldKey: "total", title: "Total" }] }, features: { pagination: { enabled: false } } }),
    ])).toEqual({
      status: 422,
      body: expect.objectContaining({
        code: "invalid-config",
        nodeId: "t1",
        error: `${PhiCmsWidgetType.Table}: Table column "total" references undeclared field "total".`,
      }),
    });
  });

  it("is refused for a record Widget's action the resource does not offer, and for a resource it does not declare", async () => {
    expect((await refusal([{ id: "r1", widgetType: PhiCmsWidgetType.Record, config: { source, actions: [{ key: "lock" }] } }]))?.body.error)
      .toBe(`${PhiCmsWidgetType.Record}: Record action "lock" is not declared by resource "orders".`);
    expect((await refusal([{ id: "r2", widgetType: PhiCmsWidgetType.Record, config: { source: { ...source, resourceKey: "returns" }, actions: [] } }]))?.body.error)
      .toBe(`${PhiCmsWidgetType.Record}: Record is bound to resource "returns", which "acme/orders" does not declare.`);
  });

  it("is refused for an icon PhiIcon does not know", async () => {
    expect((await refusal([{ id: "b1", widgetType: PhiCmsWidgetType.Button, config: { icon: "Trash" } }]))?.body).toEqual(
      expect.objectContaining({ nodeId: "b1", error: `${PhiCmsWidgetType.Button}: icon names the icon "Trash", which PhiIcon does not know.` }),
    );
  });

  it("leaves a Widget on a Provider the Area does not declare alone, and still refuses an unreadable config first", async () => {
    expect(await refusal([table({ source: { providerKey: "other/rows", resourceKey: "rows" } })])).toBeNull();
    expect((await refusal([table({ broken: true })]))?.body.error).toBe(`${PhiCmsWidgetType.Table}: cannot read this config`);
  });

  it("is refused for a Controller setting the Controller cannot read", async () => {
    const send = (config: Record<string, unknown>) => validatePhiCmsStructureWrite(new Request("https://site.test/api/site/cms/page", {
      method: "POST",
      body: JSON.stringify({ area: "admin", contentWidgets: [], controllerSettings: [{ type: controllerType, config }] }),
    }) as unknown as NextRequest, loadAreaBridge);
    expect(await send({})).toBeNull();
    const response = await send({ broken: "yes" });
    expect(response?.status).toBe(422);
    expect(await response?.json()).toEqual(expect.objectContaining({ code: "invalid-config", controllerType, field: "broken" }));
  });

  it("is refused for an Overlay with a signal route nobody can read", async () => {
    const send = (signalRoutes: unknown) => validatePhiCmsStructureWrite(new Request("https://site.test/api/site/cms/page", {
      method: "POST",
      body: JSON.stringify({ area: "admin", overlays: [{ id: "o1", overlayType: "modal", config: { signalRoutes } }] }),
    }) as unknown as NextRequest, loadAreaBridge);
    expect(await send(undefined)).toBeNull();
    const response = await send({ listens: [{ capabilityId: "open" }] });
    expect(response?.status).toBe(422);
    expect(await response?.json()).toEqual(expect.objectContaining({
      code: "invalid-config",
      overlayType: "modal",
      nodeId: "o1",
      field: "signalRoutes.listens[0]",
    }));
  });
});

describe("a CMS import", () => {
  const good = { id: "g", widgetType: PhiCmsWidgetType.Button, config: { icon: "plus" } };
  const bad = { id: "b", widgetType: PhiCmsWidgetType.Button, config: { broken: true } };

  const file = (parts: Record<string, unknown>) => ({
    format: PHIS_SITE_TRANSFER_FORMAT,
    version: PHIS_SITE_TRANSFER_VERSION,
    origin: `sha256:${"0".repeat(64)}`,
    sourceLocale: "en",
    modulePackages: { fingerprint: computePhisModulePackagesFingerprint([]), packages: [] },
    references: { assets: {}, pages: {} },
    parts,
  });
  const areas = (publicWidgets: unknown[], adminWidgets: unknown[]) => ({
    structure: {
      version: 2,
      contents: [],
      areas: {
        public: { tree: { contentWidgets: publicWidgets }, content: {} },
        admin: { tree: { contentWidgets: adminWidgets }, content: {} },
      },
    },
  });

  async function importing(body: unknown, loader: PhiSiteAreaBridgeLoader = loadAreaBridge) {
    const response = await validatePhiCmsImport(new Request("https://site.test/api/site/cms/import", {
      method: "POST",
      body: JSON.stringify(body),
    }) as unknown as NextRequest, loader);
    return response ? { status: response.status, body: await response.json() } : null;
  }

  it("knows the two routes that write trees", () => {
    expect(isPhiCmsImportPath(["cms", "import"])).toBe(true);
    expect(isPhiCmsImportPath(["cms", "import", "publish"])).toBe(true);
    expect(isPhiCmsImportPath(["cms", "import", "settings"])).toBe(false);
  });

  it("goes through when every Area's configs hold", async () => {
    expect(await importing({ file: file(areas([good], [good])) })).toBeNull();
  });

  it("is refused for a broken config in one of two Areas, with the place named", async () => {
    const loader = vi.fn<PhiSiteAreaBridgeLoader>(loadAreaBridge);

    expect(await importing({ file: file(areas([good], [bad])) }, loader)).toEqual({
      status: 422,
      body: expect.objectContaining({
        code: "invalid-config",
        scope: "structure:admin",
        nodeId: "b",
        error: `structure:admin ${PhiCmsWidgetType.Button}: cannot read this config`,
      }),
    });
    expect(loader.mock.calls.map(([area]) => area)).toEqual(["public", "admin"]);
  });

  it("checks Pages against their Area with the bound content in the config", async () => {
    const page = {
      area: "public",
      path: "/about",
      ownerModuleId: null,
      presetKey: null,
      meta: { title: null, description: null },
      tree: {
        contentWidgets: [{
          id: "p",
          widgetType: PhiCmsWidgetType.Button,
          config: {},
          contentBinding: { storage: "text", sourceField: "broken" },
        }],
      },
      content: { p: { storage: "text", value: "text", published: true } },
    };

    expect((await importing({ file: file({ pages: { version: 2, pages: [page], contents: [] } }) }))?.body.scope)
      .toContain("public");
  });

  it("passes content that hangs on no tree: it carries no config to read", async () => {
    const contents = [{
      instanceId: createPhiPresetCmsInstanceId({ domain: "page", ownerModuleId: "@acme/x/modules/y", presetKey: "home", nodeKey: "t" }),
      area: "public",
      ownerModuleId: "@acme/x/modules/y",
      presetKey: "home",
      storage: "text",
      value: "Hello",
      published: true,
    }];
    expect(await importing({ file: file({ pages: { version: 2, pages: [], contents } }) })).toBeNull();
  });

  it("leaves a part alone that the call does not name", async () => {
    expect(await importing({ file: file(areas([good], [bad])), parts: ["theme"] })).toBeNull();
  });

  it("is refused where the Site cannot check: an unreadable file, an Area it does not host", async () => {
    expect((await importing({ file: { format: "other" } }))?.status).toBe(400);
    expect((await importing({ file: file(areas([good], [good])) }, async () => null))?.status).toBe(422);
  });

  function raw(body: BodyInit, headers: Record<string, string> = {}, method = "POST") {
    return validatePhiCmsImport(new Request("https://site.test/api/site/cms/import", {
      method,
      headers,
      ...(method === "GET" ? {} : { body, duplex: "half" }),
    } as RequestInit) as unknown as NextRequest, loadAreaBridge);
  }

  it.each(['{"file":', "[1]", ""])("refuses the body %j rather than passing it on unchecked", async (body) => {
    expect((await raw(body))?.status).toBe(400);
  });

  it("refuses a declared length past 32 MiB with 413", async () => {
    const response = await raw("{}", { "content-length": String(32 * 1024 * 1024 + 1) });
    expect(response?.status).toBe(413);
    expect(await response?.json()).toMatchObject({ code: "too_large" });
  });

  it("counts a body that declares no length, or too small a one, and stops at 32 MiB", async () => {
    const endless = () => {
      const chunk = new Uint8Array(1024 * 1024);
      return new ReadableStream<Uint8Array>({ pull: (controller) => controller.enqueue(chunk) });
    };
    expect((await raw(endless()))?.status).toBe(413);
    expect((await raw(endless(), { "content-length": "2" }))?.status).toBe(413);
  });

  it("leaves a request that writes nothing to Core", async () => {
    expect(await raw("", {}, "GET")).toBeNull();
  });
});
