import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import type { PhiViewerAccessPolicy } from "../../../types/access";

/** Core's ladder for what defines the Site's accounting (phis-server `PHI_CORE_ACCOUNTING_LADDER`). */
const PHI_CORE_ACCOUNTING_LADDER = `${PHI_CORE_ROLE_PROVIDER_ID}:accounting` as const;

/**
 * Who works with the Site's billing documents day to day -- Documents, Dunning, To print: the Site roles Admin
 * and Accountant -- Admin through the Site-superuser rule -- and not the broader Site access `accounting`,
 * which also admits a Maintainer (phis-server AUTHORIZATION.md, `billing`; owner, 2026-11-27). Said for the
 * entries and the trees of those Accounting Pages, as Core's routes say it.
 */
export const PHI_BILLING_STAFF_ACCESS = {
  access: "roles",
  providerId: PHI_CORE_ROLE_PROVIDER_ID,
  allowedRoleFlags: PhiBaseRole.Accountant,
} as const satisfies PhiViewerAccessPolicy;

/**
 * Who reads and changes the billing settings and the number series, the Accounting Settings Pages: a Manager
 * on Core's ladder `@phis/server/core:accounting`, and the Admin, who holds every ladder (phis-server
 * `requireSiteAccountingSettingsApiContext`, AUTHORIZATION.md "Core ladders"; owner, 2026-12-09). Only an
 * Accountant or the Admin enters Accounting at all, so the level is the whole of the Page's policy.
 */
export const PHI_BILLING_SETTINGS_ACCESS = {
  access: "levels",
  ladder: PHI_CORE_ACCOUNTING_LADDER,
  minLevel: 15,
} as const satisfies PhiViewerAccessPolicy;
