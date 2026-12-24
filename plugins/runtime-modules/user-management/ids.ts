import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import type { PhiRuntimeModuleDefinition } from "../../../types/cms-plugins";
import type { PhiRuntimeModuleId } from "../contracts";
import { createPhiSharedRuntimeDataProviderKey } from "../../../constants/runtime-data-provider-key";
import { PHI_GRANTS_DATA_PROVIDER_KEY, PHI_GRANTS_RESOURCE_KEYS } from "../../../constants/grant-provider-keys";

export const PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID =
  `${PHI_SHARED_PACKAGE_NAME}/modules/user-management` as const satisfies PhiRuntimeModuleId;

/**
 * The Module's identity as its Label Sets inherit it (`definePhiRuntimeModuleLabelSet`): the id and,
 * where a Module declares one, its source locale. Stated here beside the id and spread into the
 * definition, so a Label Set a tree or a form reads does not import the definition that imports the
 * tree -- and a Module that writes in another language says so once.
 */
export const PHI_USER_MANAGEMENT_RUNTIME_MODULE_IDENTITY = {
  moduleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
} as const satisfies Pick<PhiRuntimeModuleDefinition, "moduleId" | "sourceLocale">;


export const PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS = {
  table: createPhiSharedRuntimeDataProviderKey("tables", "user-management"),
  /** What the Site lets Add-ons read of people (`users:v1`): the grants, how long the log keeps an entry, and the log. */
  usersAccess: createPhiSharedRuntimeDataProviderKey("tables", "user-management-users-access"),
  /**
   * Who holds which Core role, ladder level and duty, and where it comes from (0.12, phis-server
   * `/api/site/grants/*`): one person's access, and everybody on one ladder.
   */
  grants: PHI_GRANTS_DATA_PROVIDER_KEY,
  /** The ladders that count on the Site; `params.grantable` keeps those the viewer may grant on. */
  ladderOptions: createPhiSharedRuntimeDataProviderKey("options", "user-management-ladders"),
  /** The Form's own level options, kept to those the viewer may grant on the chosen ladder. */
  ladderLevelOptions: createPhiSharedRuntimeDataProviderKey("options", "user-management-ladder-levels"),
  /** The duties the chosen ladder declares, each by its bit as the flags field's value. */
  ladderDutyOptions: createPhiSharedRuntimeDataProviderKey("options", "user-management-ladder-duties"),
  /** The staff a ladder's Manager may grant a level to, searched on the server. */
  grantCandidates: createPhiSharedRuntimeDataProviderKey("options", "user-management-grant-candidates"),
} as const;

/** The Users page's resources about a member's account, on the Module's `table` Provider. */
export const PHI_USER_MANAGEMENT_ACCOUNT_RESOURCE_KEYS = {
  memberTokens: "member-tokens",
  identities: "identities",
} as const;

/** The resources of the grants Provider. */
export const PHI_USER_MANAGEMENT_GRANTS_RESOURCE_KEYS = PHI_GRANTS_RESOURCE_KEYS;

/** The Internal Area's page where an Add-on's Manager hands out levels and duties on its ladder. */
export const PHI_USER_MANAGEMENT_STAFF_ACCESS_PAGE_PRESET_KEY = "intra-access-page";

/** The resources of the customer data access Provider. */
export const PHI_USER_MANAGEMENT_USERS_ACCESS_RESOURCE_KEYS = {
  addons: "addons",
  retention: "retention",
  log: "log",
  /** What the active Add-ons learn about the client of a request (`/api/site/admin/addons/client-context`). */
  clientContext: "clientContext",
} as const;

export const PHI_USER_MANAGEMENT_USERS_ACCESS_PAGE_PRESET_KEY = "admin-users-access-page";
