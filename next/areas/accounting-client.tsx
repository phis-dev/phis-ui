"use client";

import {
  PHI_ACCOUNTING_RUNTIME_MODULE_CONTROLLER_CLIENT_MANIFEST,
  PHI_ACCOUNTING_RUNTIME_MODULE_CALENDAR_ADAPTER_CLIENT_MANIFEST,
  PHI_ACCOUNTING_RUNTIME_MODULE_MEDIA_SOURCE_CLIENT_MANIFEST,
  PHI_ACCOUNTING_RUNTIME_MODULE_UI_PROVIDER_CLIENT_MANIFEST,
  PHI_ACCOUNTING_RUNTIME_MODULE_DATA_PROVIDER_CLIENT_MANIFEST,
  PHI_ACCOUNTING_RUNTIME_MODULE_RENDER_CLIENT_MANIFEST,
} from "../../plugins/runtime-modules/client-manifests/accounting";
import { PhiNextRuntimeModuleClientBoundary } from "../runtime-module-client-boundary";
import { PhiSiteModuleClientDoorsProvider } from "../../components/runtime/runtime-module-client-doors";
import {
  PHI_NO_SITE_MODULE_CLIENT_CONTRIBUTIONS,
  type PhiSiteModuleClientContributions,
} from "../../plugins/runtime-modules/site-modules-client";

/**
 * The Area's Client boundary, given what this Site installed.
 *
 * Built once from the projection rather than looked up per render: the first-party manifests, and the
 * Site's own Modules as doors that a server render opens where its trees use them
 * (`PhiRuntimeModuleClientDoors`). A Site that installed none has no doors.
 */
export function createPhiAccountingRuntimeModuleClientBoundary(
  siteModules: PhiSiteModuleClientContributions = PHI_NO_SITE_MODULE_CLIENT_CONTRIBUTIONS,
) {
  const manifests = {
    controller: PHI_ACCOUNTING_RUNTIME_MODULE_CONTROLLER_CLIENT_MANIFEST,
    render: PHI_ACCOUNTING_RUNTIME_MODULE_RENDER_CLIENT_MANIFEST,
    dataProvider: PHI_ACCOUNTING_RUNTIME_MODULE_DATA_PROVIDER_CLIENT_MANIFEST,
    calendarAdapter: PHI_ACCOUNTING_RUNTIME_MODULE_CALENDAR_ADAPTER_CLIENT_MANIFEST,
    mediaSource: PHI_ACCOUNTING_RUNTIME_MODULE_MEDIA_SOURCE_CLIENT_MANIFEST,
    uiProvider: PHI_ACCOUNTING_RUNTIME_MODULE_UI_PROVIDER_CLIENT_MANIFEST,
  };

  return function PhiAccountingRuntimeModuleClientBoundary({
    children,
  }: {
    children: React.ReactNode;
  }) {
    return (
      <PhiNextRuntimeModuleClientBoundary
        calendarAdapterManifest={manifests.calendarAdapter}
        mediaSourceManifest={manifests.mediaSource}
        controllerManifest={manifests.controller}
        dataProviderManifest={manifests.dataProvider}
        renderManifest={manifests.render}
        uiProviderManifest={manifests.uiProvider}
      >
        <PhiSiteModuleClientDoorsProvider doors={siteModules.doors}>{children}</PhiSiteModuleClientDoorsProvider>
      </PhiNextRuntimeModuleClientBoundary>
    );
  };
}

export const PhiAccountingRuntimeModuleClientBoundary = createPhiAccountingRuntimeModuleClientBoundary();
