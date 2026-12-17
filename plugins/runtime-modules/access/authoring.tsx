"use client";

import WidgetModule from "./authoring-widgets";
import { createPhiRuntimeModuleAuthoringClient } from "../client-authoring-module";
import { PHI_ACCESS_RUNTIME_MODULE_ID } from "./ids";

export const PhiAccessRuntimeModuleAuthoringClient = createPhiRuntimeModuleAuthoringClient({
  moduleId: PHI_ACCESS_RUNTIME_MODULE_ID,
  WidgetModule,
});
