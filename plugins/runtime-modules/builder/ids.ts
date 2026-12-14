import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import type { PhiRuntimeModuleDefinition } from "../../../types/cms-plugins";
import type { PhiRuntimeModuleId } from "../contracts";
import { createPhiSharedRuntimeDataProviderKey } from "../../../constants/runtime-data-provider-key";
import { PHI_AUTHORING_OPTION_PROVIDER_KEYS } from "../../../constants/authoring-option-provider-keys";

export const PHI_BUILDER_RUNTIME_MODULE_ID =
  `${PHI_SHARED_PACKAGE_NAME}/modules/builder` as const satisfies PhiRuntimeModuleId;

/**
 * The Module's identity as its Label Sets inherit it (`definePhiRuntimeModuleLabelSet`): the id and,
 * where a Module declares one, its source locale. Stated here beside the id and spread into the
 * definition, so a Label Set a tree or a form reads does not import the definition that imports the
 * tree -- and a Module that writes in another language says so once.
 */
export const PHI_BUILDER_RUNTIME_MODULE_IDENTITY = {
  moduleId: PHI_BUILDER_RUNTIME_MODULE_ID,
} as const satisfies Pick<PhiRuntimeModuleDefinition, "moduleId" | "sourceLocale">;


export const PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS = {
  forms: PHI_AUTHORING_OPTION_PROVIDER_KEYS.forms,
  builderPages: PHI_AUTHORING_OPTION_PROVIDER_KEYS.pages,
  builderAreas: createPhiSharedRuntimeDataProviderKey("options", "builder-areas"),
  areaRootRoute: createPhiSharedRuntimeDataProviderKey("options", "builder-area-root-route"),
  landingPage: createPhiSharedRuntimeDataProviderKey("options", "builder-landing-page"),
  builderNavigationSets: PHI_AUTHORING_OPTION_PROVIDER_KEYS.navigationSets,
  collectionItemRenderers: PHI_AUTHORING_OPTION_PROVIDER_KEYS.collectionItemRenderers,
  runtimeModules: createPhiSharedRuntimeDataProviderKey("options", "runtime-modules"),
  runtimeModulesTable: createPhiSharedRuntimeDataProviderKey("tables", "runtime-modules"),
  /*
   * The four Signal wiring selects cascade: the capabilities offered depend on the endpoint chosen
   * before them, and the receiver capabilities additionally have to match the sender output. The chosen
   * values reach these providers through the wiring session in the Builder workspace store, which the
   * Builder controller keeps in step with the form.
   */
  signalSenders: createPhiSharedRuntimeDataProviderKey("options", "builder-signal-senders"),
  signalSenderCapabilities: createPhiSharedRuntimeDataProviderKey("options", "builder-signal-sender-capabilities"),
  signalReceivers: createPhiSharedRuntimeDataProviderKey("options", "builder-signal-receivers"),
  signalReceiverCapabilities: createPhiSharedRuntimeDataProviderKey("options", "builder-signal-receiver-capabilities"),
  signalRoutesTable: createPhiSharedRuntimeDataProviderKey("tables", "builder-signal-routes"),
  navigationTable: createPhiSharedRuntimeDataProviderKey("tables", "builder-navigation"),
  pageSourceTree: createPhiSharedRuntimeDataProviderKey("trees", "builder-page-source"),
} as const;
