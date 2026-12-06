import { definePhiRuntimeModuleServerAreaContribution } from "../area-contributions";
import { PHI_TAXES_RUNTIME_MODULE_DEFINITION } from "./definition";
import { PHI_TAXES_RUNTIME_MODULE_FORMS } from "./forms";
import { PHI_TAXES_RUNTIME_MODULE_ROUTES } from "./presets";

/** The Accounting contribution: its Pages and Forms. */
export function createPhiTaxesRuntimeModuleServerAreaContribution() {
  return definePhiRuntimeModuleServerAreaContribution({
    moduleId: PHI_TAXES_RUNTIME_MODULE_DEFINITION.moduleId,
    catalogEntry: {
      definition: PHI_TAXES_RUNTIME_MODULE_DEFINITION,
      widgets: [],
      layouts: [],
      forms: PHI_TAXES_RUNTIME_MODULE_FORMS,
      routes: PHI_TAXES_RUNTIME_MODULE_ROUTES,
      load: () => import("./module").then((module) => module.PHI_TAXES_RUNTIME_MODULE),
    },
  });
}
