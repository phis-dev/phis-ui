import { createPhiSharedRuntimeDataProviderKey } from "./runtime-data-provider-key";

/**
 * Who holds which Core role, ladder level and duty (0.12, phis-server `/api/site/grants/*`) as a Foundation
 * contract, on the terms of `customer-file.ts`: the User Management Module answers the Table Provider
 * (`constants/runtime-module-ownership.ts`), and the Groups administration page binds its Team access and
 * join requests by these names without importing that Module. Only the Admin and Internal Areas carry it,
 * so the App's Groups page carries none of the grant code; User Management must be active where a Page
 * places it (it is in the Admin Area by default).
 */
export const PHI_GRANTS_DATA_PROVIDER_KEY = createPhiSharedRuntimeDataProviderKey("tables", "user-management-grants");

export const PHI_GRANTS_RESOURCE_KEYS = {
  /** One person's access: filters `userId` (required) and `ladder` (one ladder, without the Core roles). */
  access: "access",
  /** Everybody who stands on one ladder: filter `ladder` (required). */
  holders: "holders",
  /** What one Team carries (filter `groupId`), placed on the Groups administration page. */
  teamAccess: "teamAccess",
  /** Accepted invitations of accounts that are no staff yet, for the Maintainer or Admin to decide. */
  joinRequests: "joinRequests",
} as const;

/** The value a level cell of a grant Table holds for none; a level is its number as text. */
export const PHI_GRANT_NO_LEVEL = "0";
/** The two values a duty or role cell of a grant Table holds. */
export const PHI_GRANT_ON = "on";
export const PHI_GRANT_OFF = "off";
