import { PHI_BASE_PAGE_LAYOUT_VERSION } from "../../../components/regions/presets/phi-base-page-layout";
import type {
  PhiCmsAreaShellPresetDescriptor,
  PhiCmsRoutePresetDescriptor,
} from "../../../types/cms-module-descriptors";
import { buildPhiAreaRootRoutePresetDescriptor } from "../area-root-route";
import { PHI_BUILDER_RUNTIME_MODULE_ID } from "./ids";
import { PHI_BUILDER_PAGE_PRESET_VERSION } from "../../../components/regions/presets/phi-builder-page-preset-version";
import { PHI_BUILDER_NAVIGATION_TOUR, PHI_BUILDER_PAGES_TOUR, PHI_BUILDER_SHELLS_TOUR } from "./tour";

export const PHI_BUILDER_RUNTIME_MODULE_AREA_SHELLS = [{
  ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
  presetKey: "builder-area-preset",
  shellPresetVersion: 1,
  area: "builder",
  loadTree: ({ page, runtime }) =>
    import("./trees/phi-default-builder-area-preset-tree")
      .then((module) => module.buildPhiDefaultBuilderAreaPresetTree({ page, runtime })),
}] satisfies readonly PhiCmsAreaShellPresetDescriptor[];

const BUILDER_ROUTE_PRESETS = [
  { presetKey: "builder-shells-page", overlays: true, title: "Shells", path: "/shells", tour: PHI_BUILDER_SHELLS_TOUR },
  { presetKey: "builder-pages-page", overlays: true, title: "Pages", path: "/pages", tour: PHI_BUILDER_PAGES_TOUR },
  { presetKey: "builder-navigation-page", title: "Navigation", path: "/navigation", tour: PHI_BUILDER_NAVIGATION_TOUR },
  { presetKey: "builder-modules-page", overlays: true, title: "Modules", path: "/modules" },
] as const;

const BUILDER_WORKSPACE_ROUTES = BUILDER_ROUTE_PRESETS.map((route) => ({
  ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
  presetKey: route.presetKey,
  presetVersion: 1 + PHI_BUILDER_PAGE_PRESET_VERSION,
  area: "builder" as const,
  title: route.title,
  path: route.path,
  ...("tour" in route ? { tour: route.tour } : {}),
  ...("overlays" in route ? { overlays: route.overlays } : {}),
  loadTree: ({ page, runtime }) =>
    import("./trees/phi-default-builder-area-preset-tree")
      .then((module) => module.buildPhiDefaultBuilderPagePresetTree({
        page,
        runtime,
        ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
        presetKey: route.presetKey,
      })),
})) satisfies readonly PhiCmsRoutePresetDescriptor[];

/**
 * The Builder Settings container (SETTINGS.md sections 2 and 5): a navigation container with no address
 * of its own, into which the base Module's General page and any other Module's Settings page hang
 * themselves through the shared mount.
 */
const BUILDER_SETTINGS_ROUTES = [
  {
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    presetKey: "builder-settings-general-page",
    presetVersion: 1 + PHI_BASE_PAGE_LAYOUT_VERSION,
    area: "builder" as const,
    title: "General",
    path: "/settings/general",
    loadTree: ({ page, runtime }) =>
      import("./trees/phi-default-builder-settings-page-tree")
        .then((module) => module.buildPhiDefaultBuilderSettingsPageTree({ page, runtime })),
  },
] satisfies readonly PhiCmsRoutePresetDescriptor[];

export const PHI_BUILDER_RUNTIME_MODULE_ROUTES = [
  buildPhiAreaRootRoutePresetDescriptor({
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    area: "builder",
    navKey: "builder:sidebar",
    title: "Builder",
  }),
  ...BUILDER_WORKSPACE_ROUTES,
  ...BUILDER_SETTINGS_ROUTES,
] satisfies readonly PhiCmsRoutePresetDescriptor[];
