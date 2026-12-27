import "server-only";

import {
  PHI_AUTH_CONTROLLER_DEFINITION,
  type PhiAuthControllerConfig,
  type PhiAuthControllerPreload,
} from "./definition";
import { readPhiAuthWorkflowPreload } from "./workflow-preload";
import type { PhiRuntimeControllerDefinition } from "../../../../types/cms-plugins";

export const PHI_AUTH_CONTROLLER_SERVER_DEFINITION = {
  ...PHI_AUTH_CONTROLLER_DEFINITION,
  serverPreload: ({ runtime }): Promise<PhiAuthControllerPreload> => readPhiAuthWorkflowPreload(runtime),
} satisfies PhiRuntimeControllerDefinition<PhiAuthControllerConfig, PhiAuthControllerPreload>;
