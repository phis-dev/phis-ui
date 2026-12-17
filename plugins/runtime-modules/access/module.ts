import type { PhiRuntimeModule } from "../contracts";
import { PHI_ACCESS_RUNTIME_MODULE_DEFINITION } from "./definition";

export const PHI_ACCESS_RUNTIME_MODULE = {
  ...PHI_ACCESS_RUNTIME_MODULE_DEFINITION,
} satisfies PhiRuntimeModule;
