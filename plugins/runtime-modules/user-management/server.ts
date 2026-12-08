import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_FORMS } from "../../../plugins/runtime-modules/user-management/forms";
import { definePhiRuntimeModuleServerAreaContribution } from "../area-contributions";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_DEFINITION } from "./definition";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_ROUTES } from "./presets";

/** The Admin Area's User Management. The Internal Area's is `server-intra.ts`; the Builder merges both. */
export const PHI_USER_MANAGEMENT_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION =
  definePhiRuntimeModuleServerAreaContribution({
    moduleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_DEFINITION.moduleId,
    catalogEntry: {
      definition: PHI_USER_MANAGEMENT_RUNTIME_MODULE_DEFINITION,
      widgets: [],
      forms: PHI_USER_MANAGEMENT_RUNTIME_MODULE_FORMS,
      layouts: [],
      routes: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ROUTES,
      dashboardCards: {
        areas: ["admin"],
        load: () => import("./cards")
          .then((module) => module.PHI_USER_MANAGEMENT_RUNTIME_MODULE_DASHBOARD_CARDS),
      },
      load: () => import("./module").then((module) => module.PHI_USER_MANAGEMENT_RUNTIME_MODULE),
    },
  });
