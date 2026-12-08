import { definePhiAreaBaseRuntimeModuleDefinition } from "../area-base-definition";
import { PHI_ACCOUNTING_RUNTIME_MODULE_IDENTITY } from "./ids";
import {
  PHI_CORE_SERVER_BINDING,
} from "../../../types/server-capabilities";

/*
 * The Area's shell, navigation surface and root. The product directory and the customer file it carried
 * until 0.12 are the Internal base Module's (`../intra`): keeping a catalogue and looking after a customer
 * is operations; what stays here is money, and it comes from the Billing and Taxes Modules.
 */
export const PHI_ACCOUNTING_RUNTIME_MODULE_DEFINITION = definePhiAreaBaseRuntimeModuleDefinition({
  area: "accounting",
  ...PHI_ACCOUNTING_RUNTIME_MODULE_IDENTITY,
  serverBinding: PHI_CORE_SERVER_BINDING,
  description: "Locked Accounting Area shell, navigation surface and root route.",
  category: "foundation",
});
