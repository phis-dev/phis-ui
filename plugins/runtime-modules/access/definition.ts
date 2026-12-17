import type { PhiCmsAreaKey } from "../../../constants/cms-areas";
import type { PhiRuntimeModuleDefinition } from "../contracts";
import { PHI_ACCESS_RUNTIME_MODULE_IDENTITY } from "./ids";
import { PHI_CORE_SERVER_BINDING } from "../../../types/server-capabilities";
import { PHI_ACCESS_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./data-providers";
import { PHI_ACCESS_FORM_HANDLER_PROVIDER_DESCRIPTORS } from "./form-handlers";

/**
 * The Site's visitor log on the Admin page `Visitor log`: whether the Site records its page requests, how
 * it sends them, which sources posted, and which Add-ons may read them.
 *
 * Off by default and in no Area's default list. **Publishing it in an Area is what switches recording on**
 * (with a grant, Core's rule): the Site's process notes every page request and posts them to Core, so a
 * Site that never chooses this Module records nothing. It is bound to Core alone, like the other Core
 * Modules.
 */
export const PHI_ACCESS_RUNTIME_MODULE_DEFINITION = {
  ...PHI_ACCESS_RUNTIME_MODULE_IDENTITY,
  kind: "module",
  eligibleAreas: ["admin"] as const satisfies readonly PhiCmsAreaKey[],
  serverBinding: PHI_CORE_SERVER_BINDING,
  title: "Visitor log",
  description: "Records the Site's page requests for the Add-ons the Site admin allows to read them.",
  category: "foundation",
  iconFamily: "access",
  formProviders: { handlers: PHI_ACCESS_FORM_HANDLER_PROVIDER_DESCRIPTORS },
  dataProviders: PHI_ACCESS_RUNTIME_DATA_PROVIDER_DESCRIPTORS,
} satisfies PhiRuntimeModuleDefinition;
