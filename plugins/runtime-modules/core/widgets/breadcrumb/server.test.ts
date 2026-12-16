import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const readField = vi.hoisted(() => vi.fn());
vi.mock("../../../../../server-helpers/record-fields", () => ({ resolvePhiWidgetRecordField: readField }));
vi.mock("../../../../../gateway/site-nav", () => ({ fetchSiteNavigationFolderTarget: vi.fn(async () => null) }));
const moduleFolders = vi.hoisted(() => vi.fn((_area: unknown, _addresses: readonly string[]) => new Map<string, string>()));
vi.mock("../../../../../server-helpers/module-folder-targets", () => ({ resolvePhiRequestModuleFolderTargets: moduleFolders }));
vi.mock("../../../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://core", internalToken: "t" }),
}));
const recordSource = vi.hoisted(() => vi.fn());
vi.mock("../../../../../server-helpers/record-source", () => ({ resolvePhiRecordSource: recordSource }));
const linkTargets = vi.hoisted(() => vi.fn());
vi.mock("../../../../../server-helpers/cms-link-targets", () => ({ resolvePhiLinkTargetReferences: linkTargets }));
vi.mock("../../../../../helpers/site-runtime", () => ({ readPhiSiteRuntimeConfigSync: () => ({ site: { publicUrl: undefined } }) }));

import { createPhiPageReference } from "../../../../../types/references";
import { readPhiBreadcrumbTrail } from "../../../../../types/breadcrumb-trail";
import { PhiBreadcrumbWidget, buildPhiBreadcrumbStructuredData } from "./server";

const registry = {} as never;
const record = { providerKey: "shop/product", params: { slug: "chair" } };

async function titleFor(options: {
  titleField?: string;
  withRecord?: boolean;
  config?: Record<string, unknown>;
  registry?: never;
}) {
  const element = await PhiBreadcrumbWidget({
    runtime: {
      site: { key: "site" },
      area: "public",
      page: {
        path: "/shop/chair",
        title: "Whatever the Page is called",
        ...(options.withRecord === false ? {} : { record: { ...record, ...(options.titleField ? { titleField: options.titleField } : {}) } }),
      },
    },
    config: options.config ?? {},
    registry: "registry" in options ? options.registry : registry,
  } as never);
  return (element.props as { componentProps: { pageTitle: string | null } }).componentProps.pageTitle;
}

describe("breadcrumb server: the title field of the Page's record", () => {
  beforeEach(() => {
    readField.mockReset();
    readField.mockResolvedValue({ bound: true, field: { kind: "text", value: " The Chair " } });
  });

  it("reads the field the route names, as a text, through the shared memoised helper", async () => {
    expect(await titleFor({ titleField: "name" })).toBe("The Chair");
    expect(readField).toHaveBeenCalledTimes(1);
    expect(readField.mock.calls[0]![0]).toMatchObject({ registry, key: "name", kinds: ["text"] });
  });

  it("leaves the segment where the route names no titleField, whatever the Page is called", async () => {
    expect(await titleFor({})).toBeNull();
    expect(readField).not.toHaveBeenCalled();
  });

  it("leaves the segment for a Page about no record, a fixed pathLabel, showPath false and no registry", async () => {
    expect(await titleFor({ titleField: "name", withRecord: false })).toBeNull();
    expect(await titleFor({ titleField: "name", config: { pathLabel: "Here" } })).toBeNull();
    expect(await titleFor({ titleField: "name", config: { showPath: false } })).toBeNull();
    expect(await titleFor({ titleField: "name", registry: undefined })).toBeNull();
    expect(readField).not.toHaveBeenCalled();
  });

  it("never fails: no such field, an empty one, an unbound Page and a throwing read leave the segment", async () => {
    readField.mockResolvedValue({ bound: true, field: null });
    expect(await titleFor({ titleField: "name" })).toBeNull();
    readField.mockResolvedValue({ bound: true, field: { kind: "text", value: "  " } });
    expect(await titleFor({ titleField: "name" })).toBeNull();
    readField.mockResolvedValue({ bound: false });
    expect(await titleFor({ titleField: "name" })).toBeNull();
    readField.mockRejectedValue(new Error("boom"));
    expect(await titleFor({ titleField: "name" })).toBeNull();
  });
});

describe("breadcrumb server: the folders that lead somewhere", () => {
  it("links a folder a Module container leads to where the Site chose no target", async () => {
    moduleFolders.mockReturnValueOnce(new Map([["/faq", "module:faq-overview"]]));
    const element = await PhiBreadcrumbWidget({
      runtime: { site: { key: "site" }, area: "public", page: { path: "/faq/hosting", title: "Hosting" } },
      config: {},
    } as never);
    expect((element.props as { componentProps: { linkedFolderPaths: string[] } }).componentProps.linkedFolderPaths)
      .toEqual(["/faq"]);
    expect(moduleFolders).toHaveBeenLastCalledWith("public", ["/faq"]);
  });
});

describe("breadcrumb: a trail a Module's Provider states", () => {
  const category = createPhiPageReference({ kind: "module", ownerModuleId: "@acme/shop/modules/shop", presetKey: "category" });
  const catalogue = createPhiPageReference({ kind: "module", ownerModuleId: "@acme/shop/modules/shop", presetKey: "catalogue" });
  const trailBinding = { providerKey: "@acme/shop/modules/shop/records/trail", params: {} };
  const answer = [
    { label: "Shop", target: { kind: "page", reference: catalogue } },
    { label: "Software", target: { kind: "page", reference: category, params: { slug: "software" } } },
    { label: "Mac apps", target: { kind: "page", reference: category, params: { slug: "mac-apps" } } },
    { label: "Audio", target: null },
  ];

  async function render(options: { area?: string; publicUrl?: string; config?: Record<string, unknown>; registry?: never | null } = {}) {
    return PhiBreadcrumbWidget({
      runtime: {
        site: { key: "site", publicUrl: options.publicUrl ?? "https://shop.example" },
        area: options.area ?? "public",
        locale: { current: "en" },
        page: { path: "/shop/categories/audio", title: "Audio" },
      },
      config: { source: "provider", trail: trailBinding, showArea: false, ...options.config },
      registry: options.registry === null ? undefined : registry,
      widgetId: 7,
    } as never);
  }
  const parts = (element: { props: { children: unknown } }) => (element.props.children as unknown[]).filter(Boolean) as { type: unknown; props: Record<string, unknown> }[];

  beforeEach(() => {
    recordSource.mockReset();
    linkTargets.mockReset();
    recordSource.mockResolvedValue({ status: "ok", record: answer });
    linkTargets.mockResolvedValue(new Map([[catalogue, "/shop/products"], [category, "/shop/categories/:slug"]]));
  });

  it("reads the bound Provider once, resolves every Page target in one round trip, and draws its steps", async () => {
    const element = await render();
    const [script, host] = parts(element as never);
    expect(recordSource).toHaveBeenCalledTimes(1);
    expect(recordSource.mock.calls[0]![0]).toMatchObject({ binding: trailBinding });
    expect(linkTargets).toHaveBeenCalledTimes(1);
    expect([...(linkTargets.mock.calls[0]![0] as Map<string, unknown>).values()]).toEqual([
      { reference: catalogue, area: null }, { reference: category, area: null },
    ]);
    expect((host!.props.componentProps as { trail: unknown }).trail).toEqual([
      { label: "Shop", href: "/shop/products" },
      { label: "Software", href: "/shop/categories/software" },
      { label: "Mac apps", href: "/shop/categories/mac-apps" },
      { label: "Audio", href: null },
    ]);
    expect(script!.type).toBe("script");
  });

  it("writes the trail as a schema.org BreadcrumbList, absolute, the step that leads nowhere without an item", async () => {
    const element = await render();
    const [script] = parts(element as never);
    const data = JSON.parse((script!.props.dangerouslySetInnerHTML as { __html: string }).__html);
    expect(data).toEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Shop", item: "https://shop.example/shop/products" },
        { "@type": "ListItem", position: 2, name: "Software", item: "https://shop.example/shop/categories/software" },
        { "@type": "ListItem", position: 3, name: "Mac apps", item: "https://shop.example/shop/categories/mac-apps" },
        { "@type": "ListItem", position: 4, name: "Audio" },
      ],
    });
  });

  it("keeps the whole trail in the structured data with showCurrent false", async () => {
    const full = parts(await render() as never)[0]!.props.dangerouslySetInnerHTML as { __html: string };
    const hidden = parts(await render({ config: { showCurrent: false } }) as never);
    expect((hidden[0]!.props.dangerouslySetInnerHTML as { __html: string }).__html).toBe(full.__html);
    expect(JSON.parse(full.__html).itemListElement).toHaveLength(4);
    expect((hidden[1]!.props as { componentProps: { trail: unknown[] } }).componentProps.trail).toHaveLength(4);
  });

  it("escapes what would close the script, and states nothing outside Public or without an absolute base", async () => {
    recordSource.mockResolvedValue({ status: "ok", record: [{ label: "</script><b>", target: null }] });
    const [script] = parts(await render() as never);
    expect((script!.props.dangerouslySetInnerHTML as { __html: string }).__html).not.toContain("<");
    expect(parts(await render({ area: "app" }) as never).some((part) => part.type === "script")).toBe(false);
    expect(buildPhiBreadcrumbStructuredData([{ label: "Shop", href: "/shop" }], null)).toBeNull();
    expect(buildPhiBreadcrumbStructuredData([], "https://shop.example")).toBeNull();
  });

  it("draws the root and the Area alone where the Provider has no record, and no trail outside a page render", async () => {
    recordSource.mockResolvedValue({ status: "missing" });
    const [host] = parts(await render() as never);
    expect((host!.props.componentProps as { trail: unknown }).trail).toEqual([]);
    recordSource.mockClear();
    const [bare] = parts(await render({ registry: null }) as never);
    expect((bare!.props.componentProps as { trail: unknown }).trail).toEqual([]);
    expect(recordSource).not.toHaveBeenCalled();
  });

  it("reports a Provider that cannot be read, an answer that is no trail and a missing binding as a failure", async () => {
    recordSource.mockResolvedValue({ status: "unavailable", reason: "down" });
    expect(await render()).toMatchObject({ props: { description: "down", widgetId: 7 } });
    recordSource.mockResolvedValue({ status: "ok", record: { items: [] } });
    expect(await render()).toMatchObject({ props: { description: expect.stringContaining("answered no trail") } });
    expect(await render({ config: { trail: null } })).toMatchObject({ props: { description: "No trail Provider is chosen." } });
  });

  it("reads a trail strictly: steps with words, each target a link target or nothing", () => {
    expect(readPhiBreadcrumbTrail([{ label: " Shop ", target: null }, { label: "Docs", target: { kind: "external", href: "https://x.example" } }]))
      .toEqual([{ label: "Shop", target: null }, { label: "Docs", target: { kind: "external", href: "https://x.example" } }]);
    for (const wrong of [null, {}, [{ label: "" }], [{ label: "A", target: "/shop" }], [{ target: null }], ["Shop"]]) {
      expect(readPhiBreadcrumbTrail(wrong)).toBeNull();
    }
  });
});
