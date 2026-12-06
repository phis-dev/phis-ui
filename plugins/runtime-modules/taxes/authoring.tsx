"use client";

import WidgetModule from "./authoring-widgets";
import { createPhiRuntimeModuleAuthoringClient } from "../client-authoring-module";
import { PHI_TAXES_RUNTIME_MODULE_ID } from "./ids";

export const PhiTaxesRuntimeModuleAuthoringClient = createPhiRuntimeModuleAuthoringClient({
  moduleId: PHI_TAXES_RUNTIME_MODULE_ID,
  WidgetModule,
});
