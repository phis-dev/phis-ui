import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import type { PhiRuntimeModuleDefinition } from "../../../types/cms-plugins";
import type { PhiRuntimeModuleId } from "../contracts";
import { createPhiSharedRuntimeDataProviderKey } from "../../../constants/runtime-data-provider-key";

/**
 * The access Module, `@phis/ui/modules/access`. Core reads this id (`PHIS_ACCESS_MODULE_ID` in
 * `@phis/contracts/access-log`): the Site records page requests while this Module is published in some Area
 * and some Add-on holds an access-log grant. The two must stay one string; the Module's test holds them to it.
 */
export const PHI_ACCESS_RUNTIME_MODULE_ID =
  `${PHI_SHARED_PACKAGE_NAME}/modules/access` as const satisfies PhiRuntimeModuleId;

/**
 * The Module's identity as its Label Sets inherit it (`definePhiRuntimeModuleLabelSet`), stated beside
 * the id so a Label Set a tree reads does not import the definition that imports the tree.
 */
export const PHI_ACCESS_RUNTIME_MODULE_IDENTITY = {
  moduleId: PHI_ACCESS_RUNTIME_MODULE_ID,
} as const satisfies Pick<PhiRuntimeModuleDefinition, "moduleId" | "sourceLocale">;

export const PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS = {
  table: createPhiSharedRuntimeDataProviderKey("tables", "access"),
} as const;

/**
 * The resources of the table Provider (phis-server `/api/site/admin/access-records` and
 * `/api/site/admin/access-log-grants`): the three checks that decide whether the Site records, the sources
 * that post records, the Add-ons that hold or ask a grant, and the two records the Forms open on.
 */
export const PHI_ACCESS_TABLE_RESOURCE_KEYS = {
  status: "status",
  sources: "sources",
  grants: "grants",
  /** The settings Form's one record. */
  settings: "settings",
  /** The grant dialog's record: one Add-on, by its id. */
  grant: "grant",
} as const;

export const PHI_ACCESS_ADMIN_PAGE_PRESET_KEY = "admin-access-page";

/** The Table action that opens the grant dialog. */
export const PHI_ACCESS_GRANT_ACTION_KEY = "grant";

/** Core's bounds for the two burst thresholds (`PUT /api/site/admin/access-records`). */
export const PHI_ACCESS_BURST_MIN = 1;
export const PHI_ACCESS_BURST_MAX = 1_000_000;
