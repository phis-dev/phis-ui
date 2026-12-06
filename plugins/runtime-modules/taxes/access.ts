import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import { PHI_VIEWER_ACCESS_SITE_ADMIN, type PhiViewerAccessPolicy } from "../../../types/access";

/**
 * Who works with the Site's taxes in Accounting: the Site roles Admin and Accountant -- Admin through the
 * Site-superuser rule -- and not the broader Site access `accounting`, which also admits a Maintainer
 * (phis-server TAXES.md, "Admin routes": `requireSiteBillingApiContext`). Said for the entries and the
 * trees of the Accounting Pages, as Core's routes say it.
 */
export const PHI_TAXES_STAFF_ACCESS = {
  access: "roles",
  providerId: PHI_CORE_ROLE_PROVIDER_ID,
  allowedRoleFlags: PhiBaseRole.Accountant,
} as const satisfies PhiViewerAccessPolicy;

/**
 * Who changes the order the rate sources are asked in and the schedule: the Site's administrator alone
 * (`requireSiteAdminOnlyApiContext`, owner, 2026-12-06). An Accountant reads the order on the Sources page.
 */
export const PHI_TAXES_SETTINGS_ACCESS = PHI_VIEWER_ACCESS_SITE_ADMIN;
