import { PHI_BASE_PAGE_LAYOUT_VERSION } from "../../../components/regions/presets/phi-base-page-layout";
import type {
  PhiCmsAreaShellPresetDescriptor,
  PhiCmsDescriptorBuildContext,
  PhiCmsRoutePresetDescriptor,
} from "../../../types/cms-module-descriptors";
import { buildPhiAreaRootRoutePresetDescriptor } from "../area-root-route";
import { PhiCmsRegionType } from "../../../constants/phi-cms";
import {
  PHI_DEFAULT_PUB_AREA_COMPOSITION_NODE_KEYS,
} from "../preset-contracts/pub-area";
import { buildPhiSidebarRoutePresetDescriptor } from "../sidebar-route";
import {
  PHI_ADMIN_CREDENTIALS_PAGE_PRESET_KEY,
  PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_ADMIN_RUNTIME_MODULE_ID,
  PHI_ADMIN_WELL_KNOWN_PAGE_PRESET_KEY,
} from "./ids";
import { PHI_VIEWER_ACCESS_SITE_MAINTENANCE } from "../../../types/access";

export const PHI_ADMIN_RUNTIME_MODULE_AREA_SHELLS = [{
  ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
  presetKey: "admin-area-preset",
  shellPresetVersion: 1,
  area: "admin",
  loadTree: async ({ page, runtime }: PhiCmsDescriptorBuildContext) => {
    const [
      { buildPhiDefaultSiteAreaPresetTree },
      { buildPhiDefaultAdminAreaPresetTree },
      { mergePhiCmsShellTrees, omitPhiCmsShellCompositionNodes },
    ] = await Promise.all([
      import("../phi-default-site-area-preset-tree"),
      import("./trees/phi-default-admin-area-preset-tree"),
      import("../shell-tree-composition"),
    ]);
    const [base, overlay] = await Promise.all([
      buildPhiDefaultSiteAreaPresetTree({
        page,
        runtime,
        presetKey: "admin-area-preset",
        ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
        runtimeModuleArea: "admin",
      }),
      buildPhiDefaultAdminAreaPresetTree({ page, runtime }),
    ]);
    return mergePhiCmsShellTrees(
      omitPhiCmsShellCompositionNodes(
        base,
        { ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID, presetKey: "admin-area-preset" },
        [PhiCmsRegionType.HeaderTop, PhiCmsRegionType.HeaderMain, PhiCmsRegionType.Footer],
        PHI_DEFAULT_PUB_AREA_COMPOSITION_NODE_KEYS,
      ),
      overlay,
    );
  },
}] satisfies readonly PhiCmsAreaShellPresetDescriptor[];

const ADMIN_OWNED_ROUTES = [
  {
    presetKey: "admin-settings-general-page",
    presetVersion: 1 + PHI_BASE_PAGE_LAYOUT_VERSION,
    title: "General",
    path: "/settings/general",
    // The request dialog of the `Add-ons` panel.
    overlays: true as const,
    loadTree: ({ page, runtime }: PhiCmsDescriptorBuildContext) =>
      import("./trees/phi-default-admin-settings-page-tree")
        .then((module) => module.buildPhiDefaultAdminSettingsPageTree({ page, runtime })),
  },
].map((route) => ({
  ...route,
  ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
  area: "admin" as const,
}));

/*
 * The `.well-known` files belong to the Site (owner, 2026-12-23): a Settings page of the Site's Admin and
 * Maintainer, as Core's routes are, so its entry states its own audience instead of the Settings default.
 */
const WELL_KNOWN_ROUTE = buildPhiSidebarRoutePresetDescriptor({
  area: "admin",
  anchor: "settings",
  ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
  presetKey: PHI_ADMIN_WELL_KNOWN_PAGE_PRESET_KEY,
  title: "Well-known files",
  path: "/settings/well-known",
  itemKey: "@phis/ui/modules/admin/nav/admin/settings-well-known",
  icon: "antd:file-text",
  loadTree: ({ page, runtime }) =>
    import("./trees/phi-default-admin-well-known-page-tree")
      .then((module) => module.buildPhiDefaultAdminWellKnownPageTree({ page, runtime })),
});

export const PHI_ADMIN_RUNTIME_MODULE_ROUTES = [
  buildPhiAreaRootRoutePresetDescriptor({
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    area: "admin",
    title: "Admin",
  }),
  ...ADMIN_OWNED_ROUTES,
  {
    ...WELL_KNOWN_ROUTE,
    navigation: WELL_KNOWN_ROUTE.navigation?.map((injection) => ({
      ...injection,
      item: { ...injection.item, accessPolicy: PHI_VIEWER_ACCESS_SITE_MAINTENANCE },
    })),
  },
  // Next to the other Settings pages (Authentication ...): Site administrators' entry, Core enforces each write.
  buildPhiSidebarRoutePresetDescriptor({
    area: "admin",
    anchor: "settings",
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    presetKey: PHI_ADMIN_CREDENTIALS_PAGE_PRESET_KEY,
    title: "Credentials",
    path: "/settings/credentials",
    itemKey: "@phis/ui/modules/admin/nav/admin/settings-credentials",
    icon: "antd:lock",
    loadTree: ({ page, runtime }) =>
      import("../../../components/secrets/credentials-page/page-tree").then(async (module) =>
        module.buildPhiCredentialsPageTree({
          page,
          runtime,
          binding: {
            scope: "admin",
            ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
            presetKey: PHI_ADMIN_CREDENTIALS_PAGE_PRESET_KEY,
            providerKey: PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS.credentials,
            widgetTypeKey: "secret-instance-actions",
            readLabels: (await import("./trees/admin-credentials-labels")).readPhiAdminCredentialsPageLabels,
          },
        })),
  }),
] satisfies readonly PhiCmsRoutePresetDescriptor[];
