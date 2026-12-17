import { definePhiRuntimeModuleServerAreaContribution } from "../area-contributions";
import { PHI_ACCESS_RUNTIME_MODULE_DEFINITION } from "./definition";
import { PHI_ACCESS_RUNTIME_MODULE_FORMS } from "./forms";
import { PHI_ACCESS_RUNTIME_MODULE_ROUTES } from "./presets";

export const PHI_ACCESS_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION =
  definePhiRuntimeModuleServerAreaContribution({
    moduleId: PHI_ACCESS_RUNTIME_MODULE_DEFINITION.moduleId,
    catalogEntry: {
      definition: PHI_ACCESS_RUNTIME_MODULE_DEFINITION,
      widgets: [],
      layouts: [],
      forms: PHI_ACCESS_RUNTIME_MODULE_FORMS,
      routes: PHI_ACCESS_RUNTIME_MODULE_ROUTES,
      load: () => import("./module").then((module) => module.PHI_ACCESS_RUNTIME_MODULE),
    },
  });
