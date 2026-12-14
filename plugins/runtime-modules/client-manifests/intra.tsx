"use client";

import dynamic from "next/dynamic";
import { createPhiRuntimeModuleControllerClientManifestFromAreaContributions } from "../area-contributions-controller-client";
import { PHI_INTRA_RUNTIME_MODULE_CONTROLLER_CLIENT_AREA_CONTRIBUTIONS } from "../client-area-contributions/intra";
import { PHI_COMMON_RUNTIME_MODULE_RENDER_CLIENT_MANIFEST, PHI_COMMON_RUNTIME_MODULE_UI_PROVIDER_CLIENT_MANIFEST } from "./common";
import { PHI_COMMON_RUNTIME_MODULE_DATA_PROVIDER_CLIENT_MANIFEST } from "./common-data-providers";
import { extendPhiRuntimeModuleDataProviderClientManifest } from "../../../components/runtime/runtime-module-data-provider-client-manifest";
import { PHI_INTRA_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../intra/client-data-providers";
import { PHI_DASHBOARD_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../dashboard/client-data-providers";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../user-management/client-data-providers";
import {
  definePhiRuntimeModuleRenderClient,
  extendPhiRuntimeModuleRenderClientManifest,
} from "../../../components/runtime/runtime-module-render-client-manifest";
import { PhiCmsWidgetType } from "../../../constants/cms-widget-types";
export { PHI_COMMON_RUNTIME_MODULE_CALENDAR_ADAPTER_CLIENT_MANIFEST as PHI_INTRA_RUNTIME_MODULE_CALENDAR_ADAPTER_CLIENT_MANIFEST } from "./common";
export { PHI_COMMON_RUNTIME_MODULE_MEDIA_SOURCE_CLIENT_MANIFEST as PHI_INTRA_RUNTIME_MODULE_MEDIA_SOURCE_CLIENT_MANIFEST } from "./common";

export const PHI_INTRA_RUNTIME_MODULE_UI_PROVIDER_CLIENT_MANIFEST =
  PHI_COMMON_RUNTIME_MODULE_UI_PROVIDER_CLIENT_MANIFEST;

export const PHI_INTRA_RUNTIME_MODULE_CONTROLLER_CLIENT_MANIFEST =
  createPhiRuntimeModuleControllerClientManifestFromAreaContributions(
    PHI_INTRA_RUNTIME_MODULE_CONTROLLER_CLIENT_AREA_CONTRIBUTIONS,
  );

// The dialogs of the Credentials page an Add-on's Manager keeps its credentials on.
export const PHI_INTRA_RUNTIME_MODULE_RENDER_CLIENT_MANIFEST =
  extendPhiRuntimeModuleRenderClientManifest(
    PHI_COMMON_RUNTIME_MODULE_RENDER_CLIENT_MANIFEST,
    [
      [
        PhiCmsWidgetType.IntraSecretInstanceActions,
        definePhiRuntimeModuleRenderClient(
          dynamic(() => import("../intra/widgets/secret-instance-actions/client").then((module) => module.PhiSecretInstanceActionsWidgetClient)),
        ),
      ],
    ],
  );

export const PHI_INTRA_RUNTIME_MODULE_DATA_PROVIDER_CLIENT_MANIFEST =
  extendPhiRuntimeModuleDataProviderClientManifest(
    PHI_COMMON_RUNTIME_MODULE_DATA_PROVIDER_CLIENT_MANIFEST,
    [
      ...PHI_INTRA_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
      ...PHI_DASHBOARD_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
      ...PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
    ],
  );
