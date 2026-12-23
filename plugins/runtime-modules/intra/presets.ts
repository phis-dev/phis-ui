import type {
  PhiCmsAreaShellPresetDescriptor,
  PhiCmsDescriptorBuildContext,
  PhiCmsRoutePresetDescriptor,
} from "../../../types/cms-module-descriptors";
import { buildPhiAreaRootRoutePresetDescriptor } from "../area-root-route";
import { buildPhiSidebarRoutePresetDescriptor } from "../sidebar-route";
import { PhiCmsRegionType } from "../../../constants/phi-cms";
import { PHI_DEFAULT_PUB_AREA_COMPOSITION_NODE_KEYS } from "../preset-contracts/pub-area";
import type { PhiViewerAccessPolicy } from "../../../types/access";
import {
  PHI_INTRA_CREDENTIALS_DATA_PROVIDER_KEY,
  PHI_INTRA_CREDENTIALS_PAGE_PRESET_KEY,
  PHI_INTRA_CUSTOMER_FILE_PAGE_PRESET_KEY,
  PHI_INTRA_PRODUCTS_PAGE_PRESET_KEY,
  PHI_INTRA_RUNTIME_MODULE_ID,
} from "./ids";
import { PHI_INTRA_CUSTOMER_FILE_ACCESS, PHI_INTRA_PRODUCT_DIRECTORY_ACCESS } from "./customer-file-access";

/*
 * What the Internal base Module brings: the Site shell for its Area, the Area root, the Site's product
 * directory and staff's customer file. The root lands on the first sidebar entry a viewer can see -- the
 * Dashboard Module's where it is on, the Module's own entries after it (in preset-key order).
 *
 * The Area admits every staff member, Staff included, so the two Pages' entries state who they are for:
 * a person who may enter the Area is not therefore somebody Core answers these routes for.
 */

export const PHI_INTRA_RUNTIME_MODULE_AREA_SHELLS = [
  {
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    presetKey: "intra-area-preset",
    shellPresetVersion: 1,
    area: "intra",
    // A staff Area's shell, composed as the Admin's and the Accounting one are.
    loadTree: async ({ page, runtime }: PhiCmsDescriptorBuildContext) => {
      const [
        { buildPhiDefaultSiteAreaPresetTree },
        { buildPhiDefaultIntraAreaPresetTree },
        { mergePhiCmsShellTrees, omitPhiCmsShellCompositionNodes },
      ] = await Promise.all([
        import("../phi-default-site-area-preset-tree"),
        import("./trees/phi-default-intra-area-preset-tree"),
        import("../shell-tree-composition"),
      ]);
      const [base, overlay] = await Promise.all([
        buildPhiDefaultSiteAreaPresetTree({
          page,
          runtime,
          presetKey: "intra-area-preset",
          ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
          runtimeModuleArea: "intra",
        }),
        buildPhiDefaultIntraAreaPresetTree({ page, runtime }),
      ]);
      return mergePhiCmsShellTrees(
        omitPhiCmsShellCompositionNodes(
          base,
          { ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID, presetKey: "intra-area-preset" },
          [PhiCmsRegionType.HeaderTop, PhiCmsRegionType.HeaderMain, PhiCmsRegionType.Footer],
          PHI_DEFAULT_PUB_AREA_COMPOSITION_NODE_KEYS,
        ),
        overlay,
      );
    },
  },
] satisfies readonly PhiCmsAreaShellPresetDescriptor[];

export const PHI_INTRA_RUNTIME_MODULE_ROUTES = [
  buildPhiAreaRootRoutePresetDescriptor({
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    area: "intra",
    title: "Internal",
  }),
  /*
   * The product directory, the Area's own Page: every supplier Add-on's products land in it, so it
   * belongs to none of them, and it works with no shop at all (phis-server SERVER_ADDONS.md,
   * `products:v1`). Core asks its `accounting` access of every request the Page makes.
   */
  withPhiNavigationAccess(buildPhiSidebarRoutePresetDescriptor({
    area: "intra",
    anchor: "main",
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    presetKey: PHI_INTRA_PRODUCTS_PAGE_PRESET_KEY,
    title: "Product directory",
    path: "/products",
    itemKey: "@phis/ui/modules/intra/nav/intra/products",
    icon: "antd:appstore",
    overlays: true,
    loadTree: ({ page, runtime }) =>
      import("./trees/phi-default-intra-products-page-tree")
        .then((module) => module.buildPhiDefaultIntraProductsPageTree({ page, runtime })),
  }), PHI_INTRA_PRODUCT_DIRECTORY_ACCESS),
  /*
   * Staff's customer file on one member: the entry states the access as the Page and Core's route do. A
   * Supporter's file is the Support Module's own Page over the same Core route, not this one.
   */
  withPhiNavigationAccess(buildPhiSidebarRoutePresetDescriptor({
    area: "intra",
    anchor: "main",
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    presetKey: PHI_INTRA_CUSTOMER_FILE_PAGE_PRESET_KEY,
    title: "Customer file",
    path: "/customer-file",
    itemKey: "@phis/ui/modules/intra/nav/intra/customer-file",
    icon: "antd:idcard",
    overlays: true,
    loadTree: ({ page, runtime }) =>
      import("./trees/phi-default-intra-customer-file-page-tree")
        .then((module) => module.buildPhiDefaultIntraCustomerFilePageTree({ page, runtime })),
  }), PHI_INTRA_CUSTOMER_FILE_ACCESS),
  /*
   * Where an Add-on's Manager keeps the credentials its Add-on lets Managers manage (`ManagerMayManage`),
   * under Settings beside Access. The entry states no policy of its own -- none can say "Manager of some
   * Add-on" -- so it is shown to whoever the Area admits; Core lists and accepts only what the viewer may
   * manage. Delete and Share stay Site administrators' (the Admin's Page).
   */
  buildPhiSidebarRoutePresetDescriptor({
    area: "intra",
    anchor: "settings",
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    presetKey: PHI_INTRA_CREDENTIALS_PAGE_PRESET_KEY,
    title: "Credentials",
    path: "/settings/credentials",
    itemKey: "@phis/ui/modules/intra/nav/intra/settings/credentials",
    icon: "antd:lock",
    loadTree: ({ page, runtime }) =>
      import("../../../components/secrets/credentials-page/page-tree").then(async (module) =>
        module.buildPhiCredentialsPageTree({
          page,
          runtime,
          binding: {
            scope: "intra",
            ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
            presetKey: PHI_INTRA_CREDENTIALS_PAGE_PRESET_KEY,
            providerKey: PHI_INTRA_CREDENTIALS_DATA_PROVIDER_KEY,
            widgetTypeKey: "intra-secret-instance-actions",
            readLabels: (await import("./trees/intra-credentials-labels")).readPhiIntraCredentialsPageLabels,
          },
        })),
  }),
] satisfies readonly PhiCmsRoutePresetDescriptor[];

function withPhiNavigationAccess(
  descriptor: PhiCmsRoutePresetDescriptor,
  accessPolicy: PhiViewerAccessPolicy,
): PhiCmsRoutePresetDescriptor {
  return {
    ...descriptor,
    navigation: descriptor.navigation?.map((injection) => ({
      ...injection,
      item: { ...injection.item, accessPolicy },
    })),
  };
}
