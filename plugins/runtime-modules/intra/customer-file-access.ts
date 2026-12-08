import { PHI_CORE_ROLE_PROVIDER_ID, PhiBaseRole } from "@phis/contracts/access";
import type { PhiViewerAccessPolicy } from "../../../types/access";

/**
 * Who works with the customer file: the holders of the Site access `accounting` (Maintainer, Accountant;
 * an Admin through the Site-superuser rule), as phis-server's `GET /api/site/members/{userId}/file` asks
 * it. The Internal Area admits every staff member, so the Page and its entry say it themselves rather than
 * leaning on the Area. phis-server answers `support` as well, without addresses; a Supporter's file is the
 * Support Module's own Page over the same route, not this one. Said for the Page's entry and its tree.
 */
export const PHI_INTRA_CUSTOMER_FILE_ACCESS = {
  access: "roles",
  providerId: PHI_CORE_ROLE_PROVIDER_ID,
  allowedRoleFlags: PhiBaseRole.Maintainer | PhiBaseRole.Accountant,
} as const satisfies PhiViewerAccessPolicy;

/**
 * Who is offered the product directory: the holders of Core's `accounting` access, which Core asks of
 * every request the Page makes (`/api/site/products`). Stated on the entry because the Internal Area lets
 * every staff member in; while the Page stood in the Accounting Area, the Area said it.
 */
export const PHI_INTRA_PRODUCT_DIRECTORY_ACCESS = {
  access: "roles",
  providerId: PHI_CORE_ROLE_PROVIDER_ID,
  allowedRoleFlags: PhiBaseRole.Maintainer | PhiBaseRole.Accountant,
} as const satisfies PhiViewerAccessPolicy;

/**
 * Who reads a member's entitlements and reports their delivery in the customer file: the Site roles Admin
 * and Accountant -- Admin through the Site-superuser rule -- as Core's `billing` guard on
 * `/api/site/accounting/entitlements` says it, never a Maintainer, whose file shows no Entitlements.
 */
export const PHI_INTRA_ENTITLEMENTS_ACCESS = {
  access: "roles",
  providerId: PHI_CORE_ROLE_PROVIDER_ID,
  allowedRoleFlags: PhiBaseRole.Accountant,
} as const satisfies PhiViewerAccessPolicy;
