import { definePhiRuntimeModuleServerAreaContribution } from "../area-contributions";
import { PHI_EDITOR_RUNTIME_MODULE_DEFINITION } from "./definition";
import {
  PHI_EDITOR_RUNTIME_MODULE_AREA_SHELLS,
  PHI_EDITOR_RUNTIME_MODULE_ROUTES,
} from "./presets";
import { PHI_EDITOR_RUNTIME_MODULE_FORMS } from "./forms";
import { PHI_EDITOR_RUNTIME_MODULE_WIDGETS } from "./widgets";

export const PHI_EDITOR_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION =
  definePhiRuntimeModuleServerAreaContribution({
    moduleId: PHI_EDITOR_RUNTIME_MODULE_DEFINITION.moduleId,
    catalogEntry: {
      definition: PHI_EDITOR_RUNTIME_MODULE_DEFINITION,
      widgets: PHI_EDITOR_RUNTIME_MODULE_WIDGETS,
      forms: PHI_EDITOR_RUNTIME_MODULE_FORMS,
      layouts: [],
      areaShells: PHI_EDITOR_RUNTIME_MODULE_AREA_SHELLS,
      routes: PHI_EDITOR_RUNTIME_MODULE_ROUTES,
      load: () => import("./module").then((module) => module.PHI_EDITOR_RUNTIME_MODULE),
    },
  });
