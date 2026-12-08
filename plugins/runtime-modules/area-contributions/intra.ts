import { createPhiCommonRuntimeModuleServerAreaContributions } from "./common";
import { createPhiDashboardRuntimeModuleServerAreaContribution } from "../dashboard/server";
import { PHI_INTRA_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION } from "../intra/server";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION } from "../user-management/server-intra";

/*
 * The Internal Area: the common Modules (Conversations among them), the Dashboard, its own base Module, and
 * User Management for its Staff access page (an Add-on's Manager grants levels and duties there).
 * The staff work of the Add-ons -- shop operations, licence support, the support queue -- arrives as Site
 * Modules eligible for `intra`, through the Site's projection rather than this list.
 */
export const PHI_INTRA_RUNTIME_MODULE_AREA_CONTRIBUTIONS = [
  ...createPhiCommonRuntimeModuleServerAreaContributions(),
  createPhiDashboardRuntimeModuleServerAreaContribution(),
  PHI_INTRA_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION,
  PHI_USER_MANAGEMENT_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION,
] as const;
