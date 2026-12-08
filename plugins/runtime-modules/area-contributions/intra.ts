import { createPhiCommonRuntimeModuleServerAreaContributions } from "./common";
import { createPhiDashboardRuntimeModuleServerAreaContribution } from "../dashboard/server";
import { PHI_INTRA_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION } from "../intra/server";

/*
 * The Internal Area: the common Modules (Conversations among them), the Dashboard and its own base Module.
 * The staff work of the Add-ons -- shop operations, licence support, the support queue -- arrives as Site
 * Modules eligible for `intra`, through the Site's projection rather than this list.
 */
export const PHI_INTRA_RUNTIME_MODULE_AREA_CONTRIBUTIONS = [
  ...createPhiCommonRuntimeModuleServerAreaContributions(),
  createPhiDashboardRuntimeModuleServerAreaContribution(),
  PHI_INTRA_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION,
] as const;
