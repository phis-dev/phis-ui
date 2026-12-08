import { PHI_USER_MANAGEMENT_GRANT_FORMS } from "./forms-grant";
import { definePhiRuntimeModuleServerAreaContribution } from "../area-contributions";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_DEFINITION } from "./definition";
import { PHI_USER_MANAGEMENT_INTRA_ROUTES } from "./presets-intra";

/**
 * The Internal Area's User Management: the Staff access page and its grant Form, nothing of the Admin's
 * (`server.ts`). One contribution per Area, so an Area carries what it shows; the Builder merges both.
 */
export const PHI_USER_MANAGEMENT_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION =
  definePhiRuntimeModuleServerAreaContribution({
    moduleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_DEFINITION.moduleId,
    catalogEntry: {
      definition: PHI_USER_MANAGEMENT_RUNTIME_MODULE_DEFINITION,
      widgets: [],
      forms: PHI_USER_MANAGEMENT_GRANT_FORMS,
      layouts: [],
      routes: PHI_USER_MANAGEMENT_INTRA_ROUTES,
      load: () => import("./module").then((module) => module.PHI_USER_MANAGEMENT_RUNTIME_MODULE),
    },
  });
