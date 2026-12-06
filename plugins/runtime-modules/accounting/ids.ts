import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import type { PhiRuntimeModuleDefinition } from "../../../types/cms-plugins";
import type { PhiRuntimeModuleId } from "../contracts";
import { createPhiSharedRuntimeDataProviderKey } from "../../../constants/runtime-data-provider-key";
import { createPhiPresetCmsInstanceIdMap } from "../../../types/cms-instance-id";
import { createPhiFormId } from "../../../types/form-id";

export const PHI_ACCOUNTING_RUNTIME_MODULE_ID =
  `${PHI_SHARED_PACKAGE_NAME}/modules/accounting` as const satisfies PhiRuntimeModuleId;

/**
 * The Module's identity as its Label Sets inherit it (`definePhiRuntimeModuleLabelSet`): the id and,
 * where a Module declares one, its source locale. Stated here beside the id and spread into the
 * definition, so a Label Set a tree reads does not import the definition that imports the tree.
 */
export const PHI_ACCOUNTING_RUNTIME_MODULE_IDENTITY = {
  moduleId: PHI_ACCOUNTING_RUNTIME_MODULE_ID,
} as const satisfies Pick<PhiRuntimeModuleDefinition, "moduleId" | "sourceLocale">;

/**
 * The Site's product directory (phis-server SERVER_ADDONS.md, `products:v1`): every product of every
 * supplier Add-on, as the Site operator administers it. A Page of the Accounting Area itself rather than
 * of a shop, because every supplier's products land in it and it has to work with no shop at all.
 */
export const PHI_ACCOUNTING_PRODUCTS_DATA_PROVIDER_KEY = createPhiSharedRuntimeDataProviderKey("tables", "accounting-products");

/** The one resource the directory's Provider answers. */
export const PHI_ACCOUNTING_PRODUCTS_RESOURCE_KEY = "products";

export const PHI_ACCOUNTING_PRODUCTS_PAGE_PRESET_KEY = "accounting-products-page";

const PHI_ACCOUNTING_PRODUCTS_PAGE_PRESET = {
  domain: "page",
  ownerModuleId: PHI_ACCOUNTING_RUNTIME_MODULE_ID,
  presetKey: PHI_ACCOUNTING_PRODUCTS_PAGE_PRESET_KEY,
} as const;

export const PHI_ACCOUNTING_PRODUCTS_PAGE_LAYOUT_IDS = createPhiPresetCmsInstanceIdMap(
  PHI_ACCOUNTING_PRODUCTS_PAGE_PRESET,
  ["layoutTerms", "layoutTermsFooter"],
);

export const PHI_ACCOUNTING_PRODUCTS_PAGE_OVERLAY_IDS = createPhiPresetCmsInstanceIdMap(
  PHI_ACCOUNTING_PRODUCTS_PAGE_PRESET,
  ["overlayTerms"],
);

export const PHI_ACCOUNTING_PRODUCTS_PAGE_WIDGET_IDS = createPhiPresetCmsInstanceIdMap(
  PHI_ACCOUNTING_PRODUCTS_PAGE_PRESET,
  ["widgetTable", "widgetTerms", "widgetTermsNote", "widgetTermsCommands"],
);

/**
 * Staff's customer file on one member (phis-server `GET /api/site/members/{userId}/file`), a Page of the
 * Accounting Area beside the product directory.
 */
export const PHI_ACCOUNTING_CUSTOMER_FILE_PAGE_PRESET_KEY = "accounting-customer-file-page";

const PHI_ACCOUNTING_CUSTOMER_FILE_PAGE_PRESET = {
  domain: "page",
  ownerModuleId: PHI_ACCOUNTING_RUNTIME_MODULE_ID,
  presetKey: PHI_ACCOUNTING_CUSTOMER_FILE_PAGE_PRESET_KEY,
} as const;

/**
 * The member select and its row, the person and their addresses, the file and its note dialog, the
 * conversations with the one chosen and its Reply dialog -- every one named in a route by another.
 */
export const PHI_ACCOUNTING_CUSTOMER_FILE_PAGE_IDS = {
  widgets: createPhiPresetCmsInstanceIdMap(PHI_ACCOUNTING_CUSTOMER_FILE_PAGE_PRESET, [
    "widgetMember",
    "widgetPerson",
    "widgetAddresses",
    "widgetFile",
    "widgetThreads",
    "widgetConversation",
    "widgetNoteForm",
    "widgetNoteCommands",
    "widgetReplyForm",
    "widgetReplyCommands",
    "widgetEntitlements",
    "widgetDeliveryForm",
    "widgetDeliveryCommands",
  ]),
  overlays: createPhiPresetCmsInstanceIdMap(PHI_ACCOUNTING_CUSTOMER_FILE_PAGE_PRESET, ["overlayNote", "overlayReply", "overlayDelivery"]),
  layouts: createPhiPresetCmsInstanceIdMap(PHI_ACCOUNTING_CUSTOMER_FILE_PAGE_PRESET, [
    "layoutMember",
    "layoutNote",
    "layoutNoteFooter",
    "layoutReply",
    "layoutReplyFooter",
    "layoutDelivery",
    "layoutDeliveryFooter",
  ]),
};

/**
 * A member's entitlements as Accounting reads them (phis-server `GET /api/site/accounting/entitlements?userId=`,
 * Admin and Accountant): every entry of every source, newest first, with how far each product it delivers is
 * delivered. Shown in the customer file.
 */
export const PHI_ACCOUNTING_ENTITLEMENTS_DATA_PROVIDER_KEY = createPhiSharedRuntimeDataProviderKey("tables", "accounting-entitlements");

/** The products one entry delivers -- its own and the parts of its bundle -- as the delivery Form's choices. */
export const PHI_ACCOUNTING_ENTITLEMENT_PRODUCTS_DATA_PROVIDER_KEY = createPhiSharedRuntimeDataProviderKey("options", "accounting-entitlement-products");

export const PHI_ACCOUNTING_ENTITLEMENTS_RESOURCE_KEYS = {
  /** The member's entries, the `userId` filter naming the member. */
  entitlements: "entitlements",
  /** One entry as the delivery Form opens on it, read by its id; no Table lists it. */
  delivery: "delivery",
} as const;

/** The binding params the entitlements Table hands its Provider: words the Provider writes into a row. */
export const PHI_ACCOUNTING_ENTITLEMENT_PARAM_KEYS = {
  /** The words of a delivery state, by state. */
  deliveryStateTexts: "deliveryStateTexts",
  /** "%1: %2", a product and how far it is delivered. */
  deliveryText: "deliveryText",
  /** What a product nobody reported for yet is said to be. */
  notReportedText: "notReportedText",
} as const;

export const PHI_ACCOUNTING_FORM_IDS = {
  entitlementDelivery: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "accounting/entitlement-delivery"),
} as const;

export const PHI_ACCOUNTING_FORM_HANDLER_KEYS = {
  entitlementDelivery: "site.accounting.entitlement-delivery",
} as const;
