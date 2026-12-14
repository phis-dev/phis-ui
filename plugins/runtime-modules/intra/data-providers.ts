import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import { PHI_CREDENTIALS_TABLE_RESOURCES } from "../../../components/secrets/credentials-page/table-resources";
import type { PhiTableProviderFieldDefinition } from "../../../types/table-widget";
import {
  PHI_INTRA_CREDENTIALS_DATA_PROVIDER_KEY,
  PHI_INTRA_ENTITLEMENT_PRODUCTS_DATA_PROVIDER_KEY,
  PHI_INTRA_ENTITLEMENTS_DATA_PROVIDER_KEY,
  PHI_INTRA_ENTITLEMENTS_RESOURCE_KEYS,
  PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY,
  PHI_INTRA_PRODUCTS_RESOURCE_KEY,
  PHI_INTRA_RUNTIME_MODULE_ID,
} from "./ids";

const SALE_OPTIONS = [
  { value: "own", label: "Own" },
  { value: "referral", label: "Referral" },
  { value: "payout", label: "Payout" },
];

/**
 * The terms the operator releases (`PhisProductReleasedTerms`), once as they are in force and once as
 * they wait for the release, so a record can set the two side by side. A publisher's product never
 * released has nothing in force yet; the Site's own has nothing waiting.
 */
function termFields(prefix: "inForce" | "pending", title: string): PhiTableProviderFieldDefinition[] {
  return [
    { key: `${prefix}Sale`, title: `Sale (${title})`, type: "enum", options: SALE_OPTIONS },
    { key: `${prefix}ReferralUrl`, title: `Referral address (${title})`, type: "string" },
    { key: `${prefix}Free`, title: `Free (${title})`, type: "boolean" },
    { key: `${prefix}AccountRequired`, title: `Account required (${title})`, type: "boolean" },
    { key: `${prefix}Parts`, title: `Bundle parts (${title})`, type: "json" },
  ];
}

const STANDING_OPTIONS = [
  { value: "valid", label: "Valid" },
  { value: "not-started", label: "Not started" },
  { value: "ended", label: "Ended" },
  { value: "revoked", label: "Revoked" },
  { value: "suspended", label: "Suspended" },
  { value: "product-locked", label: "Product locked" },
];

const DELIVERY_STATE_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "delivered", label: "Delivered" },
  { value: "failed", label: "Failed" },
];

/**
 * The Site's product directory (phis-server SERVER_ADDONS.md, `products:v1`), as the operator
 * administers it: every product of every supplier Add-on, in every state.
 *
 * `live` and `authoringMode: "none"`: the Builder has no business reading a Site's products while somebody
 * composes a Page. The rows come from `GET /api/site/products` and the three acts go to
 * `POST /api/site/products/{id}/release|lock|unlock`, behind Core's Accounting guard; Core refuses them to
 * anybody else whatever a Table offers. Releasing a deliverer's claim goes to
 * `POST /api/site/accounting/products/{id}/deliverer/release`, behind Core's `billing` guard (Admin and
 * Accountant, never a Maintainer). Nothing a supplier says of its product -- title, summary, picture
 * -- is edited here: that stays the supplier's.
 */
export const PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_INTRA_PRODUCTS_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Product directory",
    description: "The Site's product directory: every supplier's products, their terms and their state.",
    resources: [
      {
        resourceKey: PHI_INTRA_PRODUCTS_RESOURCE_KEY,
        title: "Products",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "title", title: "Title", type: "string" },
          { key: "summary", title: "Summary", type: "string" },
          { key: "supplier", title: "Supplier", type: "string" },
          // The Add-on that claimed the product's delivery (`PhisProduct.deliverer`), null where its supplier reports.
          { key: "deliverer", title: "Deliverer", type: "string" },
          { key: "publisher", title: "Publisher", type: "string" },
          { key: "type", title: "Kind", type: "string" },
          {
            key: "state",
            title: "State",
            type: "enum",
            options: [
              { value: "draft", label: "Draft" },
              { value: "active", label: "Active" },
              { value: "withdrawn", label: "Withdrawn" },
              { value: "locked", label: "Locked" },
            ],
          },
          // The state as a mark, for the two acts that each apply to one side of it.
          { key: "locked", title: "Locked", type: "boolean" },
          { key: "sale", title: "Sale", type: "enum", options: SALE_OPTIONS },
          { key: "referralUrl", title: "Referral address", type: "string" },
          { key: "free", title: "Free", type: "boolean" },
          { key: "accountRequired", title: "Account required", type: "boolean" },
          { key: "counted", title: "Counted", type: "boolean" },
          { key: "parts", title: "Bundle parts", type: "json" },
          { key: "partCount", title: "Bundle parts", type: "number" },
          { key: "released", title: "Released", type: "boolean" },
          // Never released, or released with terms pending: what the release acts on.
          { key: "awaitingRelease", title: "Terms waiting for release", type: "boolean" },
          ...termFields("inForce", "in force"),
          ...termFields("pending", "waiting for release"),
          { key: "imagePath", title: "Picture", type: "string" },
          { key: "iconPath", title: "Icon", type: "string" },
          // The same two as the server's small `icon` variant, ready for a line of the list.
          { key: "imageListPath", title: "Picture (list)", type: "string" },
          { key: "iconListPath", title: "Icon (list)", type: "string" },
          { key: "version", title: "Version", type: "number" },
        ],
        query: {
          search: true,
          filterFields: ["supplier", "state", "pendingTerms"],
          sorting: "none",
          pagination: "offset",
          total: true,
        },
        recordRead: true,
        actions: [
          {
            key: "release",
            title: "Release terms",
            scope: "row",
            intent: "write",
            confirmation: "required",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "awaitingRelease", operator: "falsy" },
            ] },
          },
          {
            key: "lock",
            title: "Lock",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "locked", operator: "truthy" },
            ] },
          },
          {
            key: "unlock",
            title: "Unlock",
            scope: "row",
            intent: "write",
            confirmation: "required",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "locked", operator: "falsy" },
            ] },
          },
          {
            // Admin and Accountant only: Core's `billing` guard refuses anybody else.
            key: "releaseDeliverer",
            title: "Release deliverer",
            scope: "row",
            intent: "write",
            confirmation: "required",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "deliverer", operator: "falsy" },
            ] },
          },
        ],
      },
    ],
  },
  /*
   * A member's entitlements in the customer file (`GET /api/site/accounting/entitlements?userId=`, Core's
   * `billing` guard: Admin and Accountant), a page at a time by cursor, each with how far every product it
   * delivers is delivered. "Set delivery" reports a product's delivery as staff
   * (`POST /api/site/accounting/entitlements/{entryId}/delivery`) through the delivery Form, which opens on
   * the entry's `delivery` record.
   */
  {
    key: PHI_INTRA_ENTITLEMENTS_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Entitlements of a member",
    description: "A member's entitlements, every source's, with how far each product is delivered.",
    resources: [
      {
        resourceKey: PHI_INTRA_ENTITLEMENTS_RESOURCE_KEYS.entitlements,
        title: "Entitlements",
        rowIdentityPath: "entryId",
        fields: [
          { key: "entryId", title: "Entry", type: "number", required: true },
          { key: "productId", title: "Product ID", type: "string" },
          // The product's title, its id where the Site has no such product any more.
          { key: "productTitle", title: "Product", type: "string" },
          { key: "source", title: "Source", type: "string" },
          { key: "reference", title: "Reference", type: "string" },
          { key: "standing", title: "Standing", type: "enum", options: STANDING_OPTIONS },
          { key: "startsAt", title: "Starts", type: "datetime" },
          { key: "endsAt", title: "Ends", type: "datetime" },
          // When it stops counting; null without an end, or bound to a subscription with no paid period yet.
          { key: "until", title: "Counts until", type: "datetime" },
          { key: "subscriptionId", title: "Subscription", type: "string" },
          { key: "subscriptionStatus", title: "Subscription state", type: "string" },
          { key: "quantity", title: "Quantity", type: "number" },
          // One line per product it delivers, in the Page's words: "PhiVision Pro: Delivered".
          { key: "deliveries", title: "Delivery", type: "json" },
          { key: "createdAt", title: "Created", type: "datetime" },
          { key: "updatedAt", title: "Changed", type: "datetime" },
        ],
        query: {
          search: false,
          filterFields: ["userId"],
          sorting: "none",
          pagination: "cursor",
        },
        actions: [],
      },
      {
        resourceKey: PHI_INTRA_ENTITLEMENTS_RESOURCE_KEYS.delivery,
        title: "An entry's delivery",
        rowIdentityPath: "entryId",
        recordRead: true,
        fields: [
          { key: "entryId", title: "Entry", type: "number", required: true },
          { key: "entry", title: "Entitlement", type: "string" },
          // How far each product is delivered now, one line each, with its link.
          { key: "current", title: "Now", type: "string" },
          // The first product it delivers and its state, where the Form starts.
          { key: "product", title: "Product", type: "string" },
          { key: "state", title: "State", type: "enum", options: DELIVERY_STATE_OPTIONS },
        ],
        query: {
          search: false,
          filterFields: [],
          sorting: "none",
          pagination: "none",
        },
        actions: [],
      },
    ],
  },
  {
    key: PHI_INTRA_ENTITLEMENT_PRODUCTS_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Products of an entitlement",
    description: "The products one entitlement delivers: its own and the parts of its bundle.",
  },
  {
    key: PHI_INTRA_CREDENTIALS_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Credentials",
    description: "The credentials an Add-on lets its Managers keep (Core filters what the viewer may manage).",
    resources: [...PHI_CREDENTIALS_TABLE_RESOURCES],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
