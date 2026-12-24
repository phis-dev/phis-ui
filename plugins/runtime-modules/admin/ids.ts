import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import type { PhiRuntimeModuleDefinition } from "../../../types/cms-plugins";
import type { PhiRuntimeModuleId } from "../contracts";
import { createPhiSharedRuntimeDataProviderKey } from "../../../constants/runtime-data-provider-key";

export const PHI_ADMIN_RUNTIME_MODULE_ID =
  `${PHI_SHARED_PACKAGE_NAME}/modules/admin` as const satisfies PhiRuntimeModuleId;

/**
 * The Module's identity as its Label Sets inherit it (`definePhiRuntimeModuleLabelSet`): the id and,
 * where a Module declares one, its source locale. Stated here beside the id and spread into the
 * definition, so a Label Set a tree or a form reads does not import the definition that imports the
 * tree -- and a Module that writes in another language says so once.
 */
export const PHI_ADMIN_RUNTIME_MODULE_IDENTITY = {
  moduleId: PHI_ADMIN_RUNTIME_MODULE_ID,
} as const satisfies Pick<PhiRuntimeModuleDefinition, "moduleId" | "sourceLocale">;

export const PHI_ADMIN_RUNTIME_DATA_PROVIDER_KEYS = {
  /** The Credentials page: the Site's secret instances (`/api/site/admin/secrets`). */
  credentials: createPhiSharedRuntimeDataProviderKey("tables", "credentials"),
  /** The `Add-ons` panel of General: what the Site asked the operator for (`/api/site/admin/addon-requests`). */
  addonRequests: createPhiSharedRuntimeDataProviderKey("tables", "admin-addon-requests"),
  /** The `Well-known files` page (`/api/site/admin/well-known`). */
  wellKnown: createPhiSharedRuntimeDataProviderKey("tables", "admin-well-known"),
} as const;

export const PHI_ADMIN_CREDENTIALS_PAGE_PRESET_KEY = "admin-credentials-page";

export const PHI_ADMIN_ADDON_REQUESTS_RESOURCE_KEY = "addon-requests";
export const PHI_ADMIN_WELL_KNOWN_RESOURCE_KEY = "well-known-files";
export const PHI_ADMIN_WELL_KNOWN_PAGE_PRESET_KEY = "admin-well-known-page";
