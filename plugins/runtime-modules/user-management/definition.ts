import { PHI_USER_MANAGEMENT_RUNTIME_CONTROLLER_DEFINITION } from "../../../plugins/runtime-modules/user-management/controller/definition";
import { PHI_USER_MANAGEMENT_CONTROLLER_TYPE } from "../../../plugins/runtime-modules/user-management/controller/address";
import type { PhiCmsAreaKey } from "../../../constants/cms-areas";
import type { PhiRuntimeModuleDefinition } from "../contracts";
import { buildPhiRuntimeModuleControllerDescriptor } from "../contracts";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_IDENTITY } from "./ids";
import { PHI_CORE_SERVER_BINDING } from "../../../types/server-capabilities";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./data-providers";
import { PHI_USER_MANAGEMENT_FORM_HANDLER_PROVIDER_DESCRIPTORS } from "./form-handlers";

export const PHI_USER_MANAGEMENT_RUNTIME_MODULE_DEFINITION = {
  ...PHI_USER_MANAGEMENT_RUNTIME_MODULE_IDENTITY,
  kind: "module",
  /*
   * `admin` administers people; `intra` is where an Add-on's Manager hands out the levels and duties of
   * their Add-on (the Staff access page) -- staff who never enter the Admin Area.
   */
  eligibleAreas: ["admin", "intra"] as const satisfies readonly PhiCmsAreaKey[],
  serverBinding: PHI_CORE_SERVER_BINDING,
  controllerType: PHI_USER_MANAGEMENT_CONTROLLER_TYPE,
  controller: buildPhiRuntimeModuleControllerDescriptor(PHI_USER_MANAGEMENT_RUNTIME_CONTROLLER_DEFINITION),
  title: "User Management",
  description: "User, role, invite, and permission administration.",
  category: "foundation",
  iconFamily: "user-management",
  controllerMountPolicy: "demand",
  formProviders: { handlers: PHI_USER_MANAGEMENT_FORM_HANDLER_PROVIDER_DESCRIPTORS },
  dataProviders: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_DESCRIPTORS,
} satisfies PhiRuntimeModuleDefinition;
