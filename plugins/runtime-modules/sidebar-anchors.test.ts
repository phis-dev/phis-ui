import { describe, expect, it } from "vitest";

import { PHI_BASE_PAGE_LAYOUT_VERSION } from "../../components/regions/presets/phi-base-page-layout";
import {
  PHI_BUILDER_PAGE_PRESET_VERSION,
} from "../../components/regions/presets/phi-builder-page-preset-version";
import type { PhiCmsAreaKey } from "../../constants/cms-areas";
import { PHI_VIEWER_ACCESS_SITE_ADMIN, type PhiAccessViewer } from "../../types/access";
import type {
  PhiCmsAreaDefinition,
  PhiCmsNavigationInjectionDescriptor,
  PhiCmsResolvedNavigationItem,
  PhiCmsRoutePresetDescriptor,
  PhiRuntimeModuleId,
} from "../../types/cms-module-descriptors";
import type {
  PhiRuntimeModuleCatalogEntry,
  PhiRuntimeModuleDefinition,
} from "../../types/cms-plugins";
import { PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG } from "./catalog";
import { createPhiRuntimeModuleCatalog } from "./contracts";
import {
  compilePhiCmsActiveRouteTable,
  resolvePhiCmsActiveNavigationSurfaces,
  resolvePhiCmsDescriptorCatalog,
} from "./descriptor-compiler";
import { buildPhiSidebarRoutePresetDescriptor } from "./sidebar-route";

const loadTree = (() => {
  throw new Error("not loaded");
}) as PhiCmsRoutePresetDescriptor["loadTree"];

/** Labels, indented by depth, so an assertion reads like the sidebar it describes. */
function outline(items: readonly PhiCmsResolvedNavigationItem[], depth = 0): string[] {
  return items.flatMap((item) => [
    `${"  ".repeat(depth)}${item.label.defaultMessage}`,
    ...outline(item.children, depth + 1),
  ]);
}

describe("the first-party sidebars", () => {
  const catalog = resolvePhiCmsDescriptorCatalog(PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG);

  /* Every Module that contributes to the Area switched on: the default a new Site starts from. */
  function sidebarOf(area: PhiCmsAreaKey) {
    const definition = catalog.areaDefinitions.get(area)!;
    const activeModuleIds = new Set<PhiRuntimeModuleId>([
      definition.baseModuleId,
      PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG.platformModuleId!,
      ...(catalog.routesByArea.get(area) ?? []).map(({ descriptor }) => descriptor.ownerModuleId),
      ...(catalog.moduleNavigationByArea.get(area) ?? []).map(({ ownerModuleId }) => ownerModuleId),
    ]);
    const surface = resolvePhiCmsActiveNavigationSurfaces({
      catalog,
      area,
      activeModuleIds,
      routeTable: compilePhiCmsActiveRouteTable({ catalog, area, activeModuleIds }),
    }).find(({ navKey }) => navKey === `${area}:sidebar`);
    return outline(surface!.items);
  }

  // The Admin and the Builder end on each other: leaving stands after the Settings.
  it("open on the Dashboard and close on the Settings", () => {
    expect(sidebarOf("admin")).toEqual([
      "Dashboard",
      "CDN",
      "Groups",
      "Locales",
      "Logs",
      "Conversations",
      "Users",
      "Settings",
      "  General",
      "  Visitor log",
      "  Credentials",
      "  Well-known files",
      "  Media",
      "  Authentication",
      "  Customer data",
      "Builder",
    ]);
    expect(sidebarOf("app")).toEqual([
      "Dashboard",
      "Invoices",
      "Groups",
      "Conversations",
      "Settings",
      "  Profile",
      "  Security",
    ]);
    // The Builder's Settings used to have Media behind it, which anchored itself after the container.
    expect(sidebarOf("builder")).toEqual([
      "Dashboard",
      "Modules",
      "Shells",
      "Pages",
      "Navigation",
      "Media",
      "Revisions",
      "Theme",
      "Conversations",
      "Settings",
      "  General",
      "Admin",
    ]);
    expect(sidebarOf("accounting")).toEqual([
      "Dashboard",
      "Documents",
      "Dunning",
      "To print",
      "Taxes",
      "  Journal",
      "  Report",
      "  Failed recordings",
      "Conversations",
      // What defines the accounting, for a Manager of Accounting (owner, 2026-12-09).
      "Settings",
      "  Number series",
      "  Billing",
      "  Taxes",
      "Admin",
    ]);
    // The Internal Area: the staff Pages that belong to no Add-on, which left Accounting in 0.12.
    expect(sidebarOf("intra")).toEqual([
      "Dashboard",
      "Customer file",
      "Product directory",
      "Conversations",
      // The Admin base Module's Credentials page, where a Manager keeps what the Add-on lets them manage,
      // and User Management's Staff access page, where an Add-on's Manager hands out its levels (0.12).
      "Settings",
      "  Credentials",
      "  Access",
      "Admin",
    ]);
    /*
     * Modules' entries and nothing of the Area's own: Dashboard anchors itself to `start`, the others to
     * `main`, and entries sharing an anchor are ordered by the Module that injected them -- which is why
     * Blog stands first. A Site that wants a different order says so in the navigation overlay.
     */
    expect(sidebarOf("editor"))
      .toEqual(["Dashboard", "Blog", "Pages", "Releases", "Texts", "Translations", "News", "Conversations"]);
  });

  it("are reached by anchor alone", () => {
    // Every first-party sidebar entry names a role; none names another item's key.
    for (const route of catalog.routeByIdentity.values()) {
      for (const injection of route.navigation ?? []) {
        if (injection.navKey.endsWith(":sidebar")) {
          expect(injection.anchor, `${route.presetKey} places its entry by anchor`).toBeDefined();
        }
      }
    }
  });
});

describe("buildPhiSidebarRoutePresetDescriptor", () => {
  it("places a main Page by anchor, on the Area's own page version", () => {
    const descriptor = buildPhiSidebarRoutePresetDescriptor({
      area: "builder",
      anchor: "main",
      ownerModuleId: "@acme/shop/modules/shop",
      presetKey: "builder-shop-page",
      title: "Shop",
      path: "/shop",
      itemKey: "@acme/shop/modules/shop/nav/builder/shop",
      icon: "antd:shop",
      loadTree,
    });
    expect(descriptor).toEqual({
      ownerModuleId: "@acme/shop/modules/shop",
      presetKey: "builder-shop-page",
      presetVersion: 1 + PHI_BUILDER_PAGE_PRESET_VERSION,
      area: "builder",
      title: "Shop",
      path: "/shop",
      navigation: [{
        navKey: "builder:sidebar",
        anchor: "main",
        item: {
          itemKey: "@acme/shop/modules/shop/nav/builder/shop",
          label: { defaultMessage: "Shop" },
          icon: "antd:shop",
          routePresetKey: "builder-shop-page",
        },
      }],
      loadTree,
    });
  });

  it("mounts an Admin settings Page, shown to Site administrators", () => {
    const descriptor = buildPhiSidebarRoutePresetDescriptor({
      area: "admin",
      anchor: "settings",
      ownerModuleId: "@acme/shop/modules/shop",
      presetKey: "admin-shop-settings-page",
      title: "Shop",
      path: "/settings/shop",
      itemKey: "@acme/shop/modules/shop/nav/admin/settings",
      icon: "antd:shop",
      loadTree,
    });
    expect(descriptor.presetVersion).toBe(1 + PHI_BASE_PAGE_LAYOUT_VERSION);
    expect(descriptor.navigation?.[0]?.item.accessPolicy).toEqual(PHI_VIEWER_ACCESS_SITE_ADMIN);
  });

  it("mounts an App settings Page for everybody, and keeps a stated version", () => {
    const descriptor = buildPhiSidebarRoutePresetDescriptor({
      area: "app",
      anchor: "settings",
      ownerModuleId: "@acme/shop/modules/shop",
      presetKey: "app-shop-settings-page",
      presetVersion: 7,
      title: "Shop",
      path: "/settings/shop",
      itemKey: "@acme/shop/modules/shop/nav/app/settings",
      icon: "antd:shop",
      loadTree,
    });
    expect(descriptor.presetVersion).toBe(7);
    expect(descriptor.navigation?.[0]?.item.accessPolicy).toBeUndefined();
  });
});

describe("navigation anchors", () => {
  const PLATFORM_ID = "@test/pkg/modules/platform" as const;
  const BASE_ID = "@test/pkg/modules/base" as const;
  const OWN_KEY = "@test/pkg/modules/base/nav/own";
  const SETTINGS_KEY = "@test/pkg/modules/base/nav/settings";

  const areaDefinition: PhiCmsAreaDefinition = {
    area: "app",
    baseModuleId: BASE_ID,
    shellPresetKey: "base-shell",
    shellProviders: "module",
    navigationSurfaces: [{
      navKey: "app:sidebar",
      label: { defaultMessage: "Sidebar" },
      items: [
        { itemKey: OWN_KEY, label: { defaultMessage: "Own" }, routePresetKey: "base-own" },
        {
          itemKey: SETTINGS_KEY,
          label: { defaultMessage: "Settings" },
          standing: "last",
          children: [{
            itemKey: `${SETTINGS_KEY}/general`,
            label: { defaultMessage: "General" },
            routePresetKey: "base-general",
          }],
        },
      ],
      exportedItemKeys: [OWN_KEY, SETTINGS_KEY],
      anchors: {
        start: { parentItemKey: null, position: "leading" },
        main: { parentItemKey: null, position: "body" },
        settings: { parentItemKey: SETTINGS_KEY, position: "body" },
        end: { parentItemKey: null, position: "trailing" },
      },
    }],
  };

  function definition(moduleId: PhiRuntimeModuleId, kind: "platform" | "module") {
    const key = moduleId.split("/").at(-1)!;
    return {
      moduleId,
      kind,
      eligibleAreas: ["app"],
      serverBinding: { providerId: "@phis/server/core", requiredCapabilities: [] },
      controllerType: `@test/${key}`,
      controller: {
        pluginKey: "@test",
        key,
        title: key,
        allowedMountScopes: ["area"],
        runtimeSignals: { emits: [], listens: [] },
      },
      title: moduleId,
      description: `Test runtime module ${moduleId}.`,
      category: "other",
      iconFamily: "test",
      controllerMountPolicy: "area",
    } satisfies PhiRuntimeModuleDefinition;
  }

  function entry(
    moduleId: PhiRuntimeModuleId,
    routes: readonly PhiCmsRoutePresetDescriptor[],
    kind: "platform" | "module" = "module",
  ): PhiRuntimeModuleCatalogEntry {
    return {
      definition: definition(moduleId, kind),
      widgets: [],
      layouts: [],
      routes,
      load: async () => {
        throw new Error("not executed");
      },
    };
  }

  function page(
    moduleId: PhiRuntimeModuleId,
    name: string,
    injection?: Omit<PhiCmsNavigationInjectionDescriptor, "navKey" | "item">,
  ): PhiCmsRoutePresetDescriptor {
    return {
      ownerModuleId: moduleId,
      presetKey: name,
      presetVersion: 1,
      area: "app",
      title: name,
      path: `/${name}`,
      ...(injection
        ? {
            navigation: [{
              navKey: "app:sidebar",
              ...injection,
              item: {
                itemKey: `${moduleId}/nav/${name}`,
                label: { defaultMessage: name },
                routePresetKey: name,
              },
            } as PhiCmsNavigationInjectionDescriptor],
          }
        : {}),
      loadTree,
    };
  }

  const base = entry(BASE_ID, [page(BASE_ID, "base-own"), page(BASE_ID, "base-general")]);
  base.areaShells = [{
    ownerModuleId: BASE_ID,
    presetKey: "base-shell",
    shellPresetVersion: 1,
    area: "app",
    loadTree: () => {
      throw new Error("not loaded");
    },
  }];

  function sidebar(
    modules: readonly PhiRuntimeModuleCatalogEntry[],
    options: { definition?: PhiCmsAreaDefinition; viewer?: PhiAccessViewer } = {},
  ) {
    const catalog = resolvePhiCmsDescriptorCatalog(createPhiRuntimeModuleCatalog([
      entry(PLATFORM_ID, [], "platform"),
      base,
      ...modules,
    ], [options.definition ?? areaDefinition]));
    const activeModuleIds = new Set([
      PLATFORM_ID,
      BASE_ID,
      ...modules.map((module) => module.definition.moduleId),
    ]);
    const [surface] = resolvePhiCmsActiveNavigationSurfaces({
      catalog,
      area: "app",
      activeModuleIds,
      routeTable: compilePhiCmsActiveRouteTable({ catalog, area: "app", activeModuleIds }),
      ...(options.viewer ? { viewer: options.viewer } : {}),
    });
    return outline(surface!.items);
  }

  it("puts each role where the Area says it is", () => {
    const acme = "@acme/shop/modules/shop" as const;
    expect(sidebar([entry(acme, [
      page(acme, "shop-end", { anchor: "end" }),
      page(acme, "shop-main", { anchor: "main" }),
      page(acme, "shop-settings", { anchor: "settings" }),
      page(acme, "shop-start", { anchor: "start" }),
    ])])).toEqual([
      "shop-start",
      "Own",
      "shop-main",
      "Settings",
      "  General",
      "  shop-settings",
      "shop-end",
    ]);
  });

  it("orders entries sharing an anchor by module, preset and item", () => {
    const zeta = "@zeta/pkg/modules/zeta" as const;
    const alpha = "@alpha/pkg/modules/alpha" as const;
    expect(sidebar([
      entry(zeta, [page(zeta, "zeta-start", { anchor: "start" })]),
      entry(alpha, [page(alpha, "alpha-start", { anchor: "start" })]),
    ])).toEqual(["alpha-start", "zeta-start", "Own", "Settings", "  General"]);
  });

  it("still places a legacy entry before or after an exported item", () => {
    const legacy = "@legacy/pkg/modules/legacy" as const;
    const anchored = "@acme/shop/modules/shop" as const;
    expect(sidebar([
      entry(legacy, [
        page(legacy, "legacy-before", { parentItemKey: null, before: OWN_KEY }),
        page(legacy, "legacy-after", { parentItemKey: null, after: SETTINGS_KEY }),
        page(legacy, "legacy-child", { parentItemKey: SETTINGS_KEY }),
      ]),
      entry(anchored, [
        page(anchored, "shop-start", { anchor: "start" }),
        page(anchored, "shop-end", { anchor: "end" }),
      ]),
    ])).toEqual([
      "shop-start",
      "legacy-before",
      "Own",
      "Settings",
      "  General",
      "  legacy-child",
      // Behind the container it named, and ahead of the Area's `end`, which is the very bottom.
      "legacy-after",
      "shop-end",
    ]);
  });

  /*
   * Three refusals that used to pass the compile and fail the read: the compiler saw only what an
   * injection said about itself, and the surface, read later, met a key it already had, an anchor at
   * another depth, or a parent one reader could not see. A read may not fail, so the compile has to.
   */
  it("refuses an injected key that is already an item of the surface", () => {
    const acme = "@acme/shop/modules/shop" as const;
    const taken: PhiCmsRoutePresetDescriptor = {
      ...page(acme, "shop-main"),
      navigation: [{
        navKey: "app:sidebar",
        anchor: "main",
        item: { itemKey: OWN_KEY, label: { defaultMessage: "shop-main" }, routePresetKey: "shop-main" },
      }],
    };
    expect(() => sidebar([entry(acme, [taken])])).toThrow(/duplicate injected item key/);
  });

  it("refuses a before or after anchor that is not a sibling", () => {
    const legacy = "@legacy/pkg/modules/legacy" as const;
    // OWN_KEY is exported and stands at the root; the entry asks to stand inside Settings, beside it.
    expect(() => sidebar([
      entry(legacy, [page(legacy, "legacy-inside", { parentItemKey: SETTINGS_KEY, before: OWN_KEY })]),
    ])).toThrow(/not a sibling under/);
  });

  it("keeps a surface readable for a viewer the parent of an injection hides from", () => {
    const STAFF_KEY = "@test/pkg/modules/base/nav/staff";
    const withStaffContainer: PhiCmsAreaDefinition = {
      ...areaDefinition,
      navigationSurfaces: areaDefinition.navigationSurfaces!.map((surface) => ({
        ...surface,
        items: [
          ...surface.items,
          {
            itemKey: STAFF_KEY,
            label: { defaultMessage: "Staff" },
            accessPolicy: PHI_VIEWER_ACCESS_SITE_ADMIN,
            children: [{
              itemKey: `${STAFF_KEY}/general`,
              label: { defaultMessage: "Staff general" },
              routePresetKey: "base-general",
            }],
          },
        ],
        exportedItemKeys: [...(surface.exportedItemKeys ?? []), STAFF_KEY],
      })),
    };
    const acme = "@acme/shop/modules/shop" as const;
    const modules = [entry(acme, [page(acme, "shop-staff", { parentItemKey: STAFF_KEY })])];
    expect(sidebar(modules, { definition: withStaffContainer })).toEqual([
      "Own",
      "Staff",
      "  Staff general",
      "  shop-staff",
      "Settings",
      "  General",
    ]);
    const visitor: PhiAccessViewer = { access: "public", roleClaims: [], groupClaims: [] };
    expect(sidebar(modules, { definition: withStaffContainer, viewer: visitor })).toEqual([
      "Own",
      "Settings",
      "  General",
    ]);
  });

  it("refuses an anchor the surface does not declare", () => {
    const acme = "@acme/shop/modules/shop" as const;
    const withoutSettings: PhiCmsAreaDefinition = {
      ...areaDefinition,
      navigationSurfaces: areaDefinition.navigationSurfaces!.map((surface) => ({
        ...surface,
        anchors: { main: { parentItemKey: null, position: "body" } },
      })),
    };
    expect(() => resolvePhiCmsDescriptorCatalog(createPhiRuntimeModuleCatalog([
      entry(PLATFORM_ID, [], "platform"),
      base,
      entry(acme, [page(acme, "shop-start", { anchor: "start" })]),
    ], [withoutSettings]))).toThrow(/declares no anchor "start"/);
  });

  it("refuses an anchor combined with an item key", () => {
    const acme = "@acme/shop/modules/shop" as const;
    const mixed = {
      anchor: "main",
      parentItemKey: null,
      after: OWN_KEY,
    } as unknown as Omit<PhiCmsNavigationInjectionDescriptor, "navKey" | "item">;
    expect(() => sidebar([entry(acme, [page(acme, "shop-mixed", mixed)])]))
      .toThrow(/cannot be combined/);
  });

  it("refuses an Area anchor inside an entry that goes somewhere", () => {
    const pointingIntoALink: PhiCmsAreaDefinition = {
      ...areaDefinition,
      navigationSurfaces: areaDefinition.navigationSurfaces!.map((surface) => ({
        ...surface,
        anchors: { settings: { parentItemKey: OWN_KEY, position: "body" } },
      })),
    };
    expect(() => resolvePhiCmsDescriptorCatalog(createPhiRuntimeModuleCatalog([
      entry(PLATFORM_ID, [], "platform"),
      base,
    ], [pointingIntoALink]))).toThrow(/must be a navigation container/);
  });
});
