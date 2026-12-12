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
} as const;

export const PHI_ADMIN_CREDENTIALS_TABLE_RESOURCE_KEY = "instances";
export const PHI_ADMIN_CREDENTIALS_PAGE_PRESET_KEY = "admin-credentials-page";

/** The words the Credentials Table Provider says itself, handed over by the page as `source.params`. */
export const PHI_ADMIN_CREDENTIALS_TABLE_PARAM_KEYS = {
  /** Core's refusal of a delete of a bound credential; `%1` is what uses it. */
  deleteBoundText: "deleteBoundText",
  /** The line of Public fields: `%1` is the name, `%2` the value. */
  publicFieldText: "publicFieldText",
} as const;
