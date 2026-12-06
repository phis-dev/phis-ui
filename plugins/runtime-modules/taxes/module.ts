import type { PhiRuntimeModule } from "../contracts";
import { PHI_TAXES_RUNTIME_MODULE_DEFINITION } from "./definition";

export const PHI_TAXES_RUNTIME_MODULE = {
  ...PHI_TAXES_RUNTIME_MODULE_DEFINITION,
} satisfies PhiRuntimeModule;
