import { beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement } from "react";

/**
 * The runtime the Builder's Preview tab renders the target Area with (`builder/preview-runtime.server.ts`).
 *
 * Beside the module system rather than in the Builder's folder: it assembles Areas from the whole
 * first-party catalog and draws a Core Widget, which the Builder Module itself may not reach.
 *
 * The real first-party catalog, the real route table compiler, the real request store and the real
 * navigation resolver; stood in for are the Area config the Builder reads from Core, the translators and
 * the Site config the Locale switch reads -- each a fetch.
 */

vi.mock("server-only", () => ({}));

const scope = vi.hoisted(() => ({
  configFailure: null as Error | null,
}));

vi.mock("./builder/area-shell-presets.server", () => ({
  buildPhiBuilderRuntimeModulesConfigForArea: vi.fn(async () => ({
    moduleIds: [],
    unresolvedModuleIds: [],
    publicRoutePaths: [],
  })),
  buildPhiBuilderAreaLandingSelection: vi.fn(async () => {
    if (scope.configFailure) throw scope.configFailure;
    return null;
  }),
}));
vi.mock("../../server-helpers/phi-runtime", () => ({
  phiRuntime: () => ({ apiBaseUrl: "http://core.test", internalToken: "t", siteKey: "skeleton" }),
}));
vi.mock("../../gateway/tr", () => {
  const translator = { trBulk: async (labels: readonly string[]) => [...labels] };
  return {
    PHI_TR_CTX_WEB_UI_LABEL: 0,
    createGlobalTranslator: () => translator,
    createSiteTranslator: () => translator,
  };
});
vi.mock("../../gateway/site-config", () => ({
  getResolvedSiteConfig: async () => ({
    availableLocales: [{ code: "en", label: "English" }, { code: "de", label: "Deutsch" }],
    theme: null,
  }),
}));

import type { PhiCmsAreaKey } from "../../constants/cms-areas";
import type { PhiBlockRuntime } from "../../types";
import { resolvePhiDescriptorNavigationItems } from "../../components/widgets/navigation-descriptor-resolver.server";
import {
  getPhiRequestNavigationContext,
  maybeGetPhiRequestNavigationContext,
  runWithPhiRequestRuntime,
  setPhiRequestNavigationContext,
  setPhiRequestPreviewNavigationContext,
} from "../../server-helpers/request-runtime";
import { PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG } from "./catalog";
import { PhiLocaleWidget } from "./core/widgets/locale/server";
import { compilePhiCmsActiveRouteTable, resolvePhiCmsDescriptorCatalog } from "./descriptor-compiler";
import { resolvePhiRuntimeModuleSet } from "./resolver";
import { preparePhiBuilderPreviewRuntime } from "./builder/preview-runtime.server";

const catalog = PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG;
const descriptorCatalog = resolvePhiCmsDescriptorCatalog(catalog);

const builderRuntime: PhiBlockRuntime = {
  site: { id: 1, key: "skeleton", defaultLocale: "en", locales: ["en", "de"] } as unknown as PhiBlockRuntime["site"],
  locale: { current: "en" },
  area: "builder",
  viewer: { access: "authenticated", roleClaims: [], groupClaims: [] } as unknown as PhiBlockRuntime["viewer"],
  request: { searchParams: {} },
};

async function activeModuleIdsFor(area: PhiCmsAreaKey) {
  return (await resolvePhiRuntimeModuleSet({ catalog, area, moduleIds: [] })).activeModuleIds;
}

/** What the Builder's own page request prepares before anything renders (`cms-root.ts`). */
async function prepareServedBuilderArea() {
  const activeModuleIds = await activeModuleIdsFor("builder");
  return setPhiRequestNavigationContext(
    "builder",
    descriptorCatalog,
    activeModuleIds,
    compilePhiCmsActiveRouteTable({ catalog: descriptorCatalog, area: "builder", activeModuleIds }),
  );
}

async function preparePreview(targetArea: PhiCmsAreaKey) {
  return preparePhiBuilderPreviewRuntime({
    runtime: builderRuntime,
    targetArea,
    runtimeModuleCatalog: catalog,
    activeModuleIds: await activeModuleIdsFor(targetArea),
  });
}

/** One request: the store the Builder view writes and the preview reads. */
function inRequest<T>(work: () => Promise<T>) {
  return runWithPhiRequestRuntime(builderRuntime, work);
}

describe("the Builder preview runtime", () => {
  beforeEach(() => {
    scope.configFailure = null;
  });

  it("is scoped to the target Area", () => inRequest(async () => {
    await prepareServedBuilderArea();
    for (const area of ["public", "app"] as const) {
      const prepared = await preparePreview(area);
      expect(prepared.error).toBeNull();
      expect(prepared.runtime?.area).toBe(area);
      // Everything else is the Builder request's: the same Site, language and viewer.
      expect(prepared.runtime?.site).toBe(builderRuntime.site);
      expect(prepared.runtime?.locale).toBe(builderRuntime.locale);
      expect(prepared.runtime?.viewer).toBe(builderRuntime.viewer);
    }
  }));

  it("prepares the target Area's navigation, so its surfaces resolve for Public and App", () => inRequest(async () => {
    await prepareServedBuilderArea();
    expect(maybeGetPhiRequestNavigationContext("public")).toBeNull();

    const publicRuntime = (await preparePreview("public")).runtime!;
    const header = await resolvePhiDescriptorNavigationItems(publicRuntime, "public:header");
    expect(header?.length).toBeGreaterThan(0);

    const appRuntime = (await preparePreview("app")).runtime!;
    const sidebar = await resolvePhiDescriptorNavigationItems(appRuntime, "app:sidebar");
    expect(sidebar?.length).toBeGreaterThan(0);
  }));

  it("draws the Locale switch in a Public preview", () => inRequest(async () => {
    await prepareServedBuilderArea();
    // With the Builder's own runtime it stays away: the switch belongs to Public.
    expect(await PhiLocaleWidget({ runtime: builderRuntime, interactive: false })).toBeNull();

    const publicRuntime = (await preparePreview("public")).runtime!;
    const element = await PhiLocaleWidget({ runtime: publicRuntime, interactive: false });
    expect(isValidElement(element)).toBe(true);
    const props = (element as { props: { componentProps: { localeOptions: unknown[]; interactive: boolean } } })
      .props.componentProps;
    expect(props.localeOptions).toHaveLength(2);
    expect(props.interactive).toBe(false);
  }));

  it("leaves the Builder's own navigation as the request prepared it", () => inRequest(async () => {
    const served = await prepareServedBuilderArea();
    const before = await resolvePhiDescriptorNavigationItems(builderRuntime, "builder:sidebar");
    expect(before?.length).toBeGreaterThan(0);

    await preparePreview("public");
    await preparePreview("app");

    expect(getPhiRequestNavigationContext("builder")).toBe(served);
    expect(await resolvePhiDescriptorNavigationItems(builderRuntime, "builder:sidebar")).toEqual(before);
  }));

  it("previews the Area the request serves with the request's own context, and never replaces it", () => inRequest(async () => {
    const served = await prepareServedBuilderArea();
    const prepared = await preparePreview("builder");
    expect(prepared.runtime).toBe(builderRuntime);
    expect(getPhiRequestNavigationContext("builder")).toBe(served);
    expect(() => setPhiRequestPreviewNavigationContext(
      "builder",
      served.catalog,
      served.activeModuleIds,
      served.routeTable,
    )).toThrow(/serves/);
  }));

  it("settles to the error when the target Area cannot be prepared, and prepares nothing", () => inRequest(async () => {
    await prepareServedBuilderArea();
    scope.configFailure = new Error("Area config read failed");
    const prepared = await preparePreview("public");
    expect(prepared.runtime).toBeNull();
    expect(prepared.error?.message).toBe("Area config read failed");
    expect(maybeGetPhiRequestNavigationContext("public")).toBeNull();
  }));

  it("answers the page title of a Shell preview with the given title, not the Builder Page's", () => inRequest(async () => {
    await prepareServedBuilderArea();
    const withPage = { ...builderRuntime, page: { path: "/builder/phis/ui/shells", pageType: 0, title: "Shells", titleMsgId: 7 } };
    const prepared = await preparePhiBuilderPreviewRuntime({
      runtime: withPage,
      targetArea: "public",
      runtimeModuleCatalog: catalog,
      activeModuleIds: await activeModuleIdsFor("public"),
      pageTitle: "Public",
    });
    expect(prepared.runtime?.page).toMatchObject({ title: "Public", titleMsgId: null, path: "/builder/phis/ui/shells" });
    // Without a title the runtime's own Page stays, as the Pages workspace has it.
    const kept = await preparePhiBuilderPreviewRuntime({
      runtime: withPage,
      targetArea: "public",
      runtimeModuleCatalog: catalog,
      activeModuleIds: await activeModuleIdsFor("public"),
    });
    expect(kept.runtime?.page?.title).toBe("Shells");
  }));
});
