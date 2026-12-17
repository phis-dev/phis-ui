import { createPhiDashboardRuntimeModuleServerAreaContribution } from "../dashboard/server";
import { createPhiCommonRuntimeModuleServerAreaContributions } from "./common";
import { createPhiLocalizationRuntimeModuleServerAreaContribution } from "../localization/server";
import { createPhiGroupsRuntimeModuleServerAreaContribution } from "../groups/server";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION } from "../user-management/server";
import { PHI_OBSERVABILITY_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION } from "../observability/server";
import { PHI_CDN_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION } from "../cdn/server";
import { PHI_ACCESS_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION } from "../access/server";
import { createPhiAuthRuntimeModuleServerAreaContribution } from "../auth/server";
import { PHI_ADMIN_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION } from "../admin/server";

export const PHI_ADMIN_RUNTIME_MODULE_AREA_CONTRIBUTIONS = [
  ...createPhiCommonRuntimeModuleServerAreaContributions(),
  createPhiAuthRuntimeModuleServerAreaContribution(),
  createPhiDashboardRuntimeModuleServerAreaContribution(),
  createPhiGroupsRuntimeModuleServerAreaContribution(),
  createPhiLocalizationRuntimeModuleServerAreaContribution(),
  PHI_OBSERVABILITY_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION,
  PHI_CDN_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION,
  PHI_USER_MANAGEMENT_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION,
  PHI_ACCESS_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION,
  PHI_ADMIN_RUNTIME_MODULE_SERVER_AREA_CONTRIBUTION,
] as const;
