import {
  PHI_INTRA_RUNTIME_MODULE_AREA_SHELLS,
  PHI_INTRA_RUNTIME_MODULE_ROUTES,
} from "./presets";
import { definePhiRuntimeModuleServerAreaContribution } from "../area-contributions";
import { PHI_INTRA_RUNTIME_MODULE_DEFINITION } from "./definition";
import { PHI_INTRA_RUNTIME_MODULE_FORMS } from "./forms";

/** The unselectable base module of its Area. Its shell and Pages are its own (`./presets`). */
export const PHI_INTRA_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION =
  definePhiRuntimeModuleServerAreaContribution({
    moduleId: PHI_INTRA_RUNTIME_MODULE_DEFINITION.moduleId,
    catalogEntry: {
      definition: PHI_INTRA_RUNTIME_MODULE_DEFINITION,
      widgets: [],
      layouts: [],
      forms: PHI_INTRA_RUNTIME_MODULE_FORMS,
      areaShells: PHI_INTRA_RUNTIME_MODULE_AREA_SHELLS,
      routes: PHI_INTRA_RUNTIME_MODULE_ROUTES,
      load: () => import("./module").then((module) => module.PHI_INTRA_RUNTIME_MODULE),
    },
  });
