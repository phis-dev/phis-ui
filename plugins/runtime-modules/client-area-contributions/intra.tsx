"use client";

import { definePhiRuntimeModuleControllerClientAreaContribution } from "../area-contributions-controller-client";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID } from "../user-management/ids";
import { PhiLazyUserManagementRuntimeControllerClient } from "../user-management/client";
import { PHI_COMMON_RUNTIME_MODULE_CONTROLLER_CLIENT_AREA_CONTRIBUTIONS } from "./common";

export const PHI_INTRA_RUNTIME_MODULE_CONTROLLER_CLIENT_AREA_CONTRIBUTIONS = [
  ...PHI_COMMON_RUNTIME_MODULE_CONTROLLER_CLIENT_AREA_CONTRIBUTIONS,
  // The Staff access page's grant workflow.
  definePhiRuntimeModuleControllerClientAreaContribution({
    moduleId: PHI_USER_MANAGEMENT_RUNTIME_MODULE_ID,
    Controller: PhiLazyUserManagementRuntimeControllerClient,
  }),
] as const;
