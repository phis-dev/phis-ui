import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import type { PhiViewerAccessPolicy } from "../../../types/access";

/** Core's ladder for what defines the Site's accounting (phis-server `PHI_CORE_ACCOUNTING_LADDER`). */
const PHI_CORE_ACCOUNTING_LADDER = `${PHI_CORE_ROLE_PROVIDER_ID}:accounting` as const;

/**
 * Who works with the Site's taxes day to day in Accounting -- Journal, Report, Failed recordings: the Site
 * roles Admin and Accountant -- Admin through the Site-superuser rule -- and not the broader Site access
 * `accounting`, which also admits a Maintainer (phis-server TAXES.md, "Admin routes":
 * `requireSiteBillingApiContext`). Said for the entries and the trees of those Accounting Pages, as Core's
 * routes say it.
 */
export const PHI_TAXES_STAFF_ACCESS = {
  access: "roles",
  providerId: PHI_CORE_ROLE_PROVIDER_ID,
  allowedRoleFlags: PhiBaseRole.Accountant,
} as const satisfies PhiViewerAccessPolicy;

/**
 * Who defines the Site's taxes -- the Accounting Settings page `Taxes`: rates, registrations, changes, rate
 * sources, their order and schedule. A Manager on Core's ladder `@phis/server/core:accounting`, and the Admin,
 * who holds every ladder (phis-server `requireSiteAccountingSettingsApiContext`, AUTHORIZATION.md "Core
 * ladders"; owner, 2026-12-09). Only an Accountant or the Admin enters Accounting at all, so the level is the
 * whole of the Page's policy.
 */
export const PHI_TAXES_DEFINITION_ACCESS = {
  access: "levels",
  ladder: PHI_CORE_ACCOUNTING_LADDER,
  minLevel: 15,
} as const satisfies PhiViewerAccessPolicy;
