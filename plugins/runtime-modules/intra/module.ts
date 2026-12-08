import type { PhiRuntimeModule } from "../contracts";
import { PHI_INTRA_RUNTIME_MODULE_DEFINITION } from "./definition";

/** No Controller, as every Area base Module: see the Accounting base Module. */
export const PHI_INTRA_RUNTIME_MODULE = {
  ...PHI_INTRA_RUNTIME_MODULE_DEFINITION,
} satisfies PhiRuntimeModule;
