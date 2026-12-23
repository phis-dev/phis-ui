import type { PhiCmsRoutePresetDescriptor } from "../../../types/cms-module-descriptors";
import type { PhiViewerAccessPolicy } from "../../../types/access";
import { buildPhiSidebarRoutePresetDescriptor } from "../sidebar-route";
import { PHI_BILLING_PAGE_PRESET_KEYS, PHI_BILLING_RUNTIME_MODULE_ID } from "./ids";
import { PHI_BILLING_SETTINGS_ACCESS, PHI_BILLING_STAFF_ACCESS } from "./access";

function withNavigationAccess(descriptor: PhiCmsRoutePresetDescriptor, accessPolicy: PhiViewerAccessPolicy): PhiCmsRoutePresetDescriptor {
  return {
    ...descriptor,
    navigation: descriptor.navigation?.map((injection) => ({ ...injection, item: { ...injection.item, accessPolicy } })),
  };
}

/*
 * The App's entry is for every member, whom the Area admits anyway: Core answers each person their own
 * documents. In Accounting, Documents is an entry of the sidebar's body and Number series a page of the
 * Area's Settings container (`settings` anchor, SETTINGS.md). Dunning and To print stand beside Documents
 * (owner, 2026-12-07: reminders are shown in Accounting, documents on paper are printed there), all three for
 * Admin and Accountant as Core's routes are (owner, 2026-11-27). Billing settings stand beside Number series,
 * both for a Manager on Core's ladder `@phis/server/core:accounting` and the Admin (owner, 2026-12-09). No
 * path lies beneath another route of the Area, so no Page is a folder.
 */
export const PHI_BILLING_RUNTIME_MODULE_ROUTES = [
  buildPhiSidebarRoutePresetDescriptor({
    area: "app",
    anchor: "main",
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    presetKey: PHI_BILLING_PAGE_PRESET_KEYS.appDocuments,
    overlays: true,
    title: "Invoices and receipts",
    /* The sidebar line says Invoices: the receipts are understood, and the whole title ran into an ellipsis (owner, 2026-12-14). */
    navLabel: "Invoices",
    path: "/billing",
    itemKey: "@phis/ui/modules/billing/nav/app/billing",
    icon: "antd:file-text",
    /* Among the App's Quick Links too (owner, 2026-12-14); the Site orders the Modules' entries in the Builder. */
    navigation: [{
      navKey: "app:footer",
      parentItemKey: null,
      item: {
        itemKey: "@phis/ui/modules/billing/nav/app/footer/billing",
        label: { defaultMessage: "Invoices" },
        icon: "antd:file-text",
        routePresetKey: PHI_BILLING_PAGE_PRESET_KEYS.appDocuments,
      },
    }],
    loadTree: ({ page, runtime }) =>
      import("./trees/app-documents-page-tree")
        .then((module) => module.buildPhiBillingAppDocumentsPageTree({ page, runtime })),
  }),
  withNavigationAccess(buildPhiSidebarRoutePresetDescriptor({
    area: "accounting",
    anchor: "main",
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    presetKey: PHI_BILLING_PAGE_PRESET_KEYS.accountingDocuments,
    overlays: true,
    title: "Documents",
    path: "/billing",
    itemKey: "@phis/ui/modules/billing/nav/accounting/documents",
    icon: "antd:file-text",
    loadTree: ({ page, runtime }) =>
      import("./trees/accounting-documents-page-tree")
        .then((module) => module.buildPhiBillingAccountingDocumentsPageTree({ page, runtime })),
  }), PHI_BILLING_STAFF_ACCESS),
  withNavigationAccess(buildPhiSidebarRoutePresetDescriptor({
    area: "accounting",
    anchor: "main",
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    presetKey: PHI_BILLING_PAGE_PRESET_KEYS.accountingDunning,
    overlays: true,
    title: "Dunning",
    path: "/dunning",
    itemKey: "@phis/ui/modules/billing/nav/accounting/dunning",
    icon: "antd:notification",
    loadTree: ({ page, runtime }) =>
      import("./trees/accounting-dunning-page-tree")
        .then((module) => module.buildPhiBillingAccountingDunningPageTree({ page, runtime })),
  }), PHI_BILLING_STAFF_ACCESS),
  withNavigationAccess(buildPhiSidebarRoutePresetDescriptor({
    area: "accounting",
    anchor: "main",
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    presetKey: PHI_BILLING_PAGE_PRESET_KEYS.accountingToPrint,
    title: "To print",
    path: "/to-print",
    itemKey: "@phis/ui/modules/billing/nav/accounting/to-print",
    icon: "antd:printer",
    loadTree: ({ page, runtime }) =>
      import("./trees/accounting-to-print-page-tree")
        .then((module) => module.buildPhiBillingAccountingToPrintPageTree({ page, runtime })),
  }), PHI_BILLING_STAFF_ACCESS),
  withNavigationAccess(buildPhiSidebarRoutePresetDescriptor({
    area: "accounting",
    anchor: "settings",
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    presetKey: PHI_BILLING_PAGE_PRESET_KEYS.accountingSeries,
    overlays: true,
    title: "Number series",
    path: "/settings/number-series",
    itemKey: "@phis/ui/modules/billing/nav/accounting/settings/number-series",
    icon: "antd:ordered-list-outlined",
    loadTree: ({ page, runtime }) =>
      import("./trees/accounting-series-page-tree")
        .then((module) => module.buildPhiBillingAccountingSeriesPageTree({ page, runtime })),
  }), PHI_BILLING_SETTINGS_ACCESS),
  withNavigationAccess(buildPhiSidebarRoutePresetDescriptor({
    area: "accounting",
    anchor: "settings",
    ownerModuleId: PHI_BILLING_RUNTIME_MODULE_ID,
    presetKey: PHI_BILLING_PAGE_PRESET_KEYS.accountingSettings,
    title: "Billing",
    path: "/settings/billing",
    itemKey: "@phis/ui/modules/billing/nav/accounting/settings/billing",
    icon: "antd:setting",
    loadTree: ({ page, runtime }) =>
      import("./trees/accounting-settings-page-tree")
        .then((module) => module.buildPhiBillingAccountingSettingsPageTree({ page, runtime })),
  }), PHI_BILLING_SETTINGS_ACCESS),
] satisfies readonly PhiCmsRoutePresetDescriptor[];
