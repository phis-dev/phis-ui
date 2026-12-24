"use client";

import type { PhiRuntimeModuleRenderClient } from "../../components/runtime/runtime-module-render-client-manifest";
import type {
  PhiRuntimeModuleCalendarAdapterClientDefinition,
  PhiRuntimeModuleDataProviderClientDefinition,
} from "../../types/cms-plugins";
import type { PhiMediaSourceClientDefinition } from "../../types/media-source";
import type { PhiPaymentCheckoutAdapterClientEntry } from "../../types/payments";
import type { PhiRuntimeModuleControllerClientAreaContribution } from "./area-contributions-controller-client";
import type {
  PhiRuntimeModuleUiProviderClientDefinition,
} from "../../components/runtime/runtime-module-ui-provider-client-manifest";
import type { PhiSiteModuleClientDoor } from "../../components/runtime/runtime-module-client-doors";

export type { PhiSiteModuleClientDoor, PhiSiteModuleClientDoorProps } from "../../components/runtime/runtime-module-client-doors";

/**
 * The Client counterpart to `site-modules.ts`, and the shape of the Client file `phis-site` generates per
 * Area: one door per package with a Module for that Area.
 *
 * A door is not opened by importing the file. Until 2026-12-06 the generated file imported every
 * package's `./client` statically, and a package's identifiers, `dynamic` stubs and Data Provider
 * loaders -- the Shop's 9.6 kB with its contract constants and the Page reference parser -- stood on every
 * Page of every Area it serves. Now each door is a `next/dynamic` component the generated file writes,
 * and a server render opens the doors of the Modules its trees use (`PhiRuntimeModuleClientDoors`).
 *
 * Split from the Server half because these carry Client loaders and must cross the "use client"
 * boundary. Like the Server half it is passed to the Area host as a value, never imported from here by
 * the host itself. Authoring contributions live in `site-modules-authoring-client.tsx` and a generated
 * file of their own, so that importing this projection cannot drag a Builder implementation into a live
 * Area's bundle.
 */
export type PhiSiteModuleClientContributions = {
  doors: readonly PhiSiteModuleClientDoor[];
};

/**
 * What one opened door adds to the Area's Client manifests: its Modules' Controllers, Render Clients,
 * Data Providers, UI providers and payment checkout adapters, and the package's Calendar adapters and media sources, which resolve
 * by key wherever the door is open.
 */
export type PhiSiteModuleClientDoorContributions = {
  controllers: readonly PhiRuntimeModuleControllerClientAreaContribution[];
  renderClients: ReadonlyArray<readonly [string, PhiRuntimeModuleRenderClient]>;
  dataProviders: readonly PhiRuntimeModuleDataProviderClientDefinition[];
  uiProviders: readonly PhiRuntimeModuleUiProviderClientDefinition[];
  calendarAdapters: readonly PhiRuntimeModuleCalendarAdapterClientDefinition[];
  paymentCheckoutAdapters: readonly PhiPaymentCheckoutAdapterClientEntry[];
  mediaSources: readonly PhiMediaSourceClientDefinition[];
};

/** A Site that installed no Modules of its own. */
export const PHI_NO_SITE_MODULE_CLIENT_CONTRIBUTIONS: PhiSiteModuleClientContributions = {
  doors: [],
};
