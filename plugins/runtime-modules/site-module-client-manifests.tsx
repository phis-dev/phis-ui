"use client";

import type { PhiModuleClientContributions } from "../../module-client";
import type { PhiRuntimeModuleId } from "../../types/cms-module-descriptors";
import {
  extendPhiRuntimeModuleCalendarAdapterClientManifest,
  type PhiRuntimeModuleCalendarAdapterClientManifest,
} from "../../components/runtime/runtime-module-calendar-adapter-client-manifest";
import {
  extendPhiRuntimeModulePaymentCheckoutAdapterClientManifest,
  type PhiRuntimeModulePaymentCheckoutAdapterClientManifest,
} from "../../components/runtime/runtime-module-payment-checkout-adapter-client-manifest";
import {
  extendPhiRuntimeModuleMediaSourceClientManifest,
  type PhiRuntimeModuleMediaSourceClientManifest,
} from "../../components/runtime/runtime-module-media-source-client-manifest";
import {
  extendPhiRuntimeModuleDataProviderClientManifest,
  type PhiRuntimeModuleDataProviderClientManifest,
} from "../../components/runtime/runtime-module-data-provider-client-manifest";
import {
  extendPhiRuntimeModuleRenderClientManifest,
  type PhiRuntimeModuleRenderClientManifest,
} from "../../components/runtime/runtime-module-render-client-manifest";
import type { PhiRuntimeModuleControllerClientManifest } from "../../components/runtime/runtime-module-controller-client-manifest";
import {
  extendPhiRuntimeModuleUiProviderClientManifest,
  type PhiRuntimeModuleUiProviderClientManifest,
} from "../../components/runtime/runtime-module-ui-provider-client-manifest";
import { extendPhiRuntimeModuleControllerClientManifest } from "./area-contributions-controller-client";
import type { PhiRuntimeModuleAuthoringClientContribution } from "./authoring-contributions-client";
import type { PhiSiteModuleAuthoringContributions } from "./site-modules-authoring-client";
import type { PhiSiteModuleClientDoorContributions } from "./site-modules-client";

/**
 * Adding what a Site's own Modules contribute to the first-party Client manifests.
 *
 * Applied by a package's Client door where it is opened (`openPhiSiteModuleClientDoor`), on top of the
 * manifests of the scope around it: the Area's first-party ones, and the doors an enclosing scope opened.
 * Neither the Skeleton nor the individual first-party manifests learn that Site Modules exist.
 *
 * Nothing is merged leniently. Every `extend...` refuses a key the first-party manifests already hold,
 * so a Site Module claiming a Widget type, Provider key, or Controller that is already taken fails
 * where it is composed rather than by quietly winning or quietly losing at render time.
 *
 */

export type PhiSiteModuleClientManifests = {
  controller: PhiRuntimeModuleControllerClientManifest;
  render: PhiRuntimeModuleRenderClientManifest;
  dataProvider: PhiRuntimeModuleDataProviderClientManifest;
  calendarAdapter: PhiRuntimeModuleCalendarAdapterClientManifest;
  paymentCheckoutAdapter: PhiRuntimeModulePaymentCheckoutAdapterClientManifest;
  mediaSource: PhiRuntimeModuleMediaSourceClientManifest;
  uiProvider: PhiRuntimeModuleUiProviderClientManifest;
};

/** What a package's Client door contributes for the Modules it places in this Area; the others are dropped. */
export function readPhiSiteModuleClientDoorContributions(
  client: PhiModuleClientContributions,
  moduleIds: readonly PhiRuntimeModuleId[],
): PhiSiteModuleClientDoorContributions {
  const placed = new Set(moduleIds);
  const modules = client.modules.filter((contribution) => placed.has(contribution.moduleId));
  return {
    controllers: modules.flatMap(({ moduleId, Controller }) => Controller ? [{ moduleId, Controller }] : []),
    renderClients: modules.flatMap((contribution) => contribution.renderClients ?? []),
    dataProviders: modules.flatMap((contribution) => contribution.dataProviders ?? []),
    uiProviders: modules.flatMap(({ moduleId, uiProvider }) => uiProvider ? [{ moduleId, Provider: uiProvider }] : []),
    paymentCheckoutAdapters: modules.flatMap(({ moduleId, paymentCheckoutAdapters }) =>
      (paymentCheckoutAdapters ?? []).map((adapter) => ({ moduleId, ...adapter }))),
    calendarAdapters: client.calendarAdapters ?? [],
    mediaSources: client.mediaSources ?? [],
  };
}

/** The manifests with what an opened door contributes; a key already held is refused, never overwritten. */
export function extendWithPhiSiteModuleClientManifests(
  contributions: PhiSiteModuleClientDoorContributions,
  base: PhiSiteModuleClientManifests,
): PhiSiteModuleClientManifests {
  return {
    controller: extendPhiRuntimeModuleControllerClientManifest(base.controller, contributions.controllers),
    render: extendPhiRuntimeModuleRenderClientManifest(base.render, contributions.renderClients),
    dataProvider: extendPhiRuntimeModuleDataProviderClientManifest(base.dataProvider, contributions.dataProviders),
    calendarAdapter: extendPhiRuntimeModuleCalendarAdapterClientManifest(base.calendarAdapter, contributions.calendarAdapters),
    paymentCheckoutAdapter: extendPhiRuntimeModulePaymentCheckoutAdapterClientManifest(
      base.paymentCheckoutAdapter,
      contributions.paymentCheckoutAdapters,
    ),
    mediaSource: extendPhiRuntimeModuleMediaSourceClientManifest(base.mediaSource, contributions.mediaSources),
    uiProvider: extendPhiRuntimeModuleUiProviderClientManifest(base.uiProvider, contributions.uiProviders),
  };
}


/**
 * The Site's own Authoring contributions, for the Builder.
 *
 * One per Module and no Area dimension: the Builder wraps an Authoring Client around the canvas for
 * every active Module so a Module can be authored inside an isolated target-Area Canvas without being
 * mounted in the Builder Area itself.
 *
 * It takes the Authoring projection rather than the live one. That is the whole separation: only the
 * Builder host imports the generated file this argument comes from, so no other Area's bundle can reach
 * an Authoring implementation.
 */
export function readAllPhiSiteModuleAuthoringClientContributions(
  contributions: PhiSiteModuleAuthoringContributions,
): readonly PhiRuntimeModuleAuthoringClientContribution[] {
  return contributions.authoring;
}

