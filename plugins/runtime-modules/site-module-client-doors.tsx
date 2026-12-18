"use client";

import { useMemo, type ComponentType } from "react";

import type { PhiModuleClientContributions } from "../../module-client";
import type { PhiSiteModuleClientDoorProps } from "../../components/runtime/runtime-module-client-doors";
import {
  PhiRuntimeModuleControllerClientManifestProvider,
  useOptionalPhiRuntimeModuleControllerClientManifest,
} from "../../components/runtime/runtime-module-controller-client-manifest";
import {
  PhiRuntimeModuleRenderClientManifestProvider,
  useOptionalPhiRuntimeModuleRenderClientManifest,
} from "../../components/runtime/runtime-module-render-client-manifest";
import {
  PhiRuntimeModuleDataProviderClientManifestProvider,
  useOptionalPhiRuntimeModuleDataProviderClientManifest,
} from "../../components/runtime/runtime-module-data-provider-client-manifest";
import {
  PhiRuntimeModuleCalendarAdapterClientManifestProvider,
  useOptionalPhiRuntimeModuleCalendarAdapterClientManifest,
} from "../../components/runtime/runtime-module-calendar-adapter-client-manifest";
import {
  PhiRuntimeModulePaymentCheckoutAdapterClientManifestProvider,
  useOptionalPhiRuntimeModulePaymentCheckoutAdapterClientManifest,
} from "../../components/runtime/runtime-module-payment-checkout-adapter-client-manifest";
import {
  PhiRuntimeModuleMediaSourceClientManifestProvider,
  useOptionalPhiRuntimeModuleMediaSourceClientManifest,
} from "../../components/runtime/runtime-module-media-source-client-manifest";
import {
  PhiRuntimeModuleUiProviderClientManifestProvider,
  useOptionalPhiRuntimeModuleUiProviderClientManifest,
} from "../../components/runtime/runtime-module-ui-provider-client-manifest";
import {
  extendWithPhiSiteModuleClientManifests,
  readPhiSiteModuleClientDoorContributions,
} from "./site-module-client-manifests";

const EMPTY = new Map<never, never>();

/**
 * A package's Client door as a component, from the module its `./client` export is.
 *
 * The generated Area file hands it to `next/dynamic` as the loaded module's shape:
 * `dynamic(() => import("<pkg>/client").then(openPhiSiteModuleClientDoor))`. Rendered, it lays what the
 * package contributes for the Modules placed in this Area over the manifests of the scope around it, so
 * everything below -- the Controller host, the Render Client hosts, the Data Provider host -- finds them,
 * and a key already held anywhere above is refused where the door opens.
 */
export function openPhiSiteModuleClientDoor(
  module: { phiModuleClientContributions: PhiModuleClientContributions },
): ComponentType<PhiSiteModuleClientDoorProps> {
  const client = module.phiModuleClientContributions;
  return function PhiSiteModuleClientDoor({ moduleIds, children }: PhiSiteModuleClientDoorProps) {
    const controller = useOptionalPhiRuntimeModuleControllerClientManifest();
    const render = useOptionalPhiRuntimeModuleRenderClientManifest();
    const dataProvider = useOptionalPhiRuntimeModuleDataProviderClientManifest();
    const calendarAdapter = useOptionalPhiRuntimeModuleCalendarAdapterClientManifest();
    const paymentCheckoutAdapter = useOptionalPhiRuntimeModulePaymentCheckoutAdapterClientManifest();
    const mediaSource = useOptionalPhiRuntimeModuleMediaSourceClientManifest();
    const uiProvider = useOptionalPhiRuntimeModuleUiProviderClientManifest();
    const manifests = useMemo(() => extendWithPhiSiteModuleClientManifests(
      readPhiSiteModuleClientDoorContributions(client, moduleIds),
      {
        controller: controller ?? EMPTY,
        render: render ?? EMPTY,
        dataProvider: dataProvider ?? EMPTY,
        calendarAdapter: calendarAdapter ?? EMPTY,
        paymentCheckoutAdapter: paymentCheckoutAdapter ?? EMPTY,
        mediaSource: mediaSource ?? EMPTY,
        uiProvider: uiProvider ?? EMPTY,
      },
    ), [calendarAdapter, controller, dataProvider, mediaSource, moduleIds, paymentCheckoutAdapter, render, uiProvider]);
    return (
      <PhiRuntimeModuleControllerClientManifestProvider manifest={manifests.controller}>
        <PhiRuntimeModuleRenderClientManifestProvider manifest={manifests.render}>
          <PhiRuntimeModuleCalendarAdapterClientManifestProvider manifest={manifests.calendarAdapter}>
            <PhiRuntimeModulePaymentCheckoutAdapterClientManifestProvider manifest={manifests.paymentCheckoutAdapter}>
            <PhiRuntimeModuleDataProviderClientManifestProvider manifest={manifests.dataProvider}>
              <PhiRuntimeModuleMediaSourceClientManifestProvider manifest={manifests.mediaSource}>
                <PhiRuntimeModuleUiProviderClientManifestProvider manifest={manifests.uiProvider}>
                  {children}
                </PhiRuntimeModuleUiProviderClientManifestProvider>
              </PhiRuntimeModuleMediaSourceClientManifestProvider>
            </PhiRuntimeModuleDataProviderClientManifestProvider>
            </PhiRuntimeModulePaymentCheckoutAdapterClientManifestProvider>
          </PhiRuntimeModuleCalendarAdapterClientManifestProvider>
        </PhiRuntimeModuleRenderClientManifestProvider>
      </PhiRuntimeModuleControllerClientManifestProvider>
    );
  };
}
