"use client";

import dynamic from "next/dynamic";
import { createPhiRuntimeModuleControllerClientManifestFromAreaContributions } from "../area-contributions-controller-client";
import { PHI_ADMIN_RUNTIME_MODULE_CONTROLLER_CLIENT_AREA_CONTRIBUTIONS } from "../client-area-contributions/admin";
import { PHI_COMMON_RUNTIME_MODULE_RENDER_CLIENT_MANIFEST, PHI_COMMON_RUNTIME_MODULE_UI_PROVIDER_CLIENT_MANIFEST } from "./common";
import { extendPhiRuntimeModuleUiProviderClientManifest } from "../../../components/runtime/runtime-module-ui-provider-client-manifest";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "../auth/ids";
import { extendPhiRuntimeModuleDataProviderClientManifest } from "../../../components/runtime/runtime-module-data-provider-client-manifest";
import { PHI_COMMON_RUNTIME_MODULE_DATA_PROVIDER_CLIENT_MANIFEST } from "./common-data-providers";
import { PHI_AUTH_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../auth/client-data-providers";
import { PHI_DASHBOARD_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../dashboard/client-data-providers";
import { PHI_GROUPS_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../groups/client-data-providers";
import { PHI_LOCALIZATION_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../localization/client-data-providers";
import { PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../observability/client-data-providers";
import { PHI_ADMIN_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../admin/client-data-providers";
import { PHI_CDN_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../cdn/client-data-providers";
import { PHI_ACCESS_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../access/client-data-providers";
import {
  definePhiRuntimeModuleRenderClient,
  extendPhiRuntimeModuleRenderClientManifest,
} from "../../../components/runtime/runtime-module-render-client-manifest";
import { PhiCmsWidgetType } from "../../../constants/cms-widget-types";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "../user-management/client-data-providers";
export { PHI_COMMON_RUNTIME_MODULE_CALENDAR_ADAPTER_CLIENT_MANIFEST as PHI_ADMIN_RUNTIME_MODULE_CALENDAR_ADAPTER_CLIENT_MANIFEST } from "./common";
export { PHI_COMMON_RUNTIME_MODULE_MEDIA_SOURCE_CLIENT_MANIFEST as PHI_ADMIN_RUNTIME_MODULE_MEDIA_SOURCE_CLIENT_MANIFEST } from "./common";

export const PHI_ADMIN_RUNTIME_MODULE_CONTROLLER_CLIENT_MANIFEST =
  createPhiRuntimeModuleControllerClientManifestFromAreaContributions(
    PHI_ADMIN_RUNTIME_MODULE_CONTROLLER_CLIENT_AREA_CONTRIBUTIONS,
  );

export const PHI_ADMIN_RUNTIME_MODULE_RENDER_CLIENT_MANIFEST =
  extendPhiRuntimeModuleRenderClientManifest(
    PHI_COMMON_RUNTIME_MODULE_RENDER_CLIENT_MANIFEST,
    [
      [
        PhiCmsWidgetType.SecretInstanceActions,
        definePhiRuntimeModuleRenderClient(
          dynamic(() => import("../admin/widgets/secret-instance-actions/client").then((module) => module.PhiSecretInstanceActionsWidgetClient)),
        ),
      ],
      [
        PhiCmsWidgetType.WellKnownActions,
        definePhiRuntimeModuleRenderClient(
          dynamic(() => import("../admin/widgets/well-known-actions/client").then((module) => module.PhiWellKnownActionsWidgetClient)),
        ),
      ],
      [
        PhiCmsWidgetType.CdnUpload,
        definePhiRuntimeModuleRenderClient(
          dynamic(() => import("../cdn/widgets/upload/client").then((module) => module.PhiCdnUploadWidgetClient)),
        ),
      ],
    ],
  );

export const PHI_ADMIN_RUNTIME_MODULE_DATA_PROVIDER_CLIENT_MANIFEST =
  extendPhiRuntimeModuleDataProviderClientManifest(
    PHI_COMMON_RUNTIME_MODULE_DATA_PROVIDER_CLIENT_MANIFEST,
    [
      ...PHI_ACCESS_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
      ...PHI_ADMIN_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
      ...PHI_AUTH_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
      ...PHI_CDN_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
      ...PHI_DASHBOARD_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
      ...PHI_GROUPS_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
      ...PHI_LOCALIZATION_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
      ...PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
      ...PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS,
    ],
  );

export const PHI_ADMIN_RUNTIME_MODULE_UI_PROVIDER_CLIENT_MANIFEST =
  extendPhiRuntimeModuleUiProviderClientManifest(
    PHI_COMMON_RUNTIME_MODULE_UI_PROVIDER_CLIENT_MANIFEST,
    [{
      moduleId: PHI_AUTH_RUNTIME_MODULE_ID,
      Provider: dynamic(() =>
        import("../auth/admin-form-ui-provider").then((module) => module.PhiAuthAdminFormUiProvider)),
    }],
  );
