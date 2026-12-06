"use client";

import {
  definePhiRuntimeModuleAuthoringClientContribution,
} from "../authoring-contributions-client";
import { PHI_ACCOUNTING_RUNTIME_MODULE_ID } from "../accounting/ids";
import { PHI_BILLING_RUNTIME_MODULE_ID } from "../billing/ids";
import { PHI_TAXES_RUNTIME_MODULE_ID } from "../taxes/ids";
import { PHI_COMMON_RUNTIME_MODULE_AUTHORING_CLIENT_CONTRIBUTIONS } from "./common";
import { PHI_DASHBOARD_RUNTIME_MODULE_AUTHORING_CLIENT_CONTRIBUTION } from "../dashboard/authoring-client";

export const PHI_ACCOUNTING_RUNTIME_MODULE_AUTHORING_CLIENT_CONTRIBUTIONS = [
    ...PHI_COMMON_RUNTIME_MODULE_AUTHORING_CLIENT_CONTRIBUTIONS,
    PHI_DASHBOARD_RUNTIME_MODULE_AUTHORING_CLIENT_CONTRIBUTION,
    definePhiRuntimeModuleAuthoringClientContribution({
      moduleId: PHI_BILLING_RUNTIME_MODULE_ID,
      loadAuthoring: () => import("../billing/authoring")
        .then((module) => module.PhiBillingRuntimeModuleAuthoringClient),
    }),
    definePhiRuntimeModuleAuthoringClientContribution({
      moduleId: PHI_TAXES_RUNTIME_MODULE_ID,
      loadAuthoring: () => import("../taxes/authoring")
        .then((module) => module.PhiTaxesRuntimeModuleAuthoringClient),
    }),
    definePhiRuntimeModuleAuthoringClientContribution({
      moduleId: PHI_ACCOUNTING_RUNTIME_MODULE_ID,
      loadAuthoring: () => import("../accounting/authoring")
        .then((module) => module.PhiAccountingRuntimeModuleAuthoringClient),
    }),
  ] as const;
