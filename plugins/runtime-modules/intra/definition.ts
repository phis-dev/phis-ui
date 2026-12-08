import { definePhiAreaBaseRuntimeModuleDefinition } from "../area-base-definition";
import { PHI_INTRA_RUNTIME_MODULE_IDENTITY } from "./ids";
import { PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./data-providers";
import { PHI_INTRA_FORM_HANDLER_PROVIDER_DESCRIPTORS } from "./forms";
import {
  PHI_CORE_SERVER_BINDING,
} from "../../../types/server-capabilities";

export const PHI_INTRA_RUNTIME_MODULE_DEFINITION = definePhiAreaBaseRuntimeModuleDefinition({
  area: "intra",
  ...PHI_INTRA_RUNTIME_MODULE_IDENTITY,
  serverBinding: PHI_CORE_SERVER_BINDING,
  description: "Locked Internal Area shell, navigation surface, root route, the Site's product directory and the customer file.",
  category: "foundation",
  formProviders: {
    handlers: PHI_INTRA_FORM_HANDLER_PROVIDER_DESCRIPTORS,
  },
  dataProviders: PHI_INTRA_RUNTIME_DATA_PROVIDER_DESCRIPTORS,
});
