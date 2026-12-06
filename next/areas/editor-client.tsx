"use client";

import {
  PHI_EDITOR_RUNTIME_MODULE_CONTROLLER_CLIENT_MANIFEST,
  PHI_EDITOR_RUNTIME_MODULE_CALENDAR_ADAPTER_CLIENT_MANIFEST,
  PHI_EDITOR_RUNTIME_MODULE_MEDIA_SOURCE_CLIENT_MANIFEST,
  PHI_EDITOR_RUNTIME_MODULE_UI_PROVIDER_CLIENT_MANIFEST,
  PHI_EDITOR_RUNTIME_MODULE_DATA_PROVIDER_CLIENT_MANIFEST,
  PHI_EDITOR_RUNTIME_MODULE_RENDER_CLIENT_MANIFEST,
} from "../../plugins/runtime-modules/client-manifests/editor";
import { PhiNextRuntimeModuleClientBoundary } from "../runtime-module-client-boundary";
import {
  PhiRuntimeModuleClientDoors,
  PhiSiteModuleClientDoorsProvider,
} from "../../components/runtime/runtime-module-client-doors";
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
 *
 * This Area opens every door from the start, because it renders whatever its Modules hold.
 */
export function createPhiEditorRuntimeModuleClientBoundary(
  siteModules: PhiSiteModuleClientContributions = PHI_NO_SITE_MODULE_CLIENT_CONTRIBUTIONS,
) {
  const manifests = {
    controller: PHI_EDITOR_RUNTIME_MODULE_CONTROLLER_CLIENT_MANIFEST,
    render: PHI_EDITOR_RUNTIME_MODULE_RENDER_CLIENT_MANIFEST,
    dataProvider: PHI_EDITOR_RUNTIME_MODULE_DATA_PROVIDER_CLIENT_MANIFEST,
    calendarAdapter: PHI_EDITOR_RUNTIME_MODULE_CALENDAR_ADAPTER_CLIENT_MANIFEST,
    mediaSource: PHI_EDITOR_RUNTIME_MODULE_MEDIA_SOURCE_CLIENT_MANIFEST,
    uiProvider: PHI_EDITOR_RUNTIME_MODULE_UI_PROVIDER_CLIENT_MANIFEST,
  };
  // Every door of the Area, open from the start: this Area renders whatever its Modules hold.
  const allModuleIds = siteModules.doors.flatMap((door) => door.moduleIds);

  return function PhiEditorRuntimeModuleClientBoundary({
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
        <PhiSiteModuleClientDoorsProvider doors={siteModules.doors}>
          <PhiRuntimeModuleClientDoors moduleIds={allModuleIds}>{children}</PhiRuntimeModuleClientDoors>
        </PhiSiteModuleClientDoorsProvider>
      </PhiNextRuntimeModuleClientBoundary>
    );
  };
}

export const PhiEditorRuntimeModuleClientBoundary = createPhiEditorRuntimeModuleClientBoundary();
