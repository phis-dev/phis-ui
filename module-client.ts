"use client";

import type { PhiRuntimeModuleControllerClient } from "./components/runtime/runtime-module-controller-client-manifest";
import type { PhiRuntimeModuleRenderClient } from "./components/runtime/runtime-module-render-client-manifest";
import type { PhiRuntimeModuleId } from "./types/cms-module-descriptors";
import type { PhiMediaSourceClientDefinition } from "./types/media-source";
import type { PhiPaymentCheckoutAdapterClientDefinition } from "./types/payments";
import type {
  PhiRuntimeModuleCalendarAdapterClientDefinition,
  PhiRuntimeModuleDataProviderClientDefinition,
  PhiRuntimeModuleUiProvider,
} from "./types/cms-plugins";

/**
 * The live Client contributions of a Module package, exported as `phiModuleClientContributions`.
 *
 * One entry per Module rather than one per package, because a package may carry several Modules and the
 * generated projection places each into the Areas that Module declares. Render loaders and Data Provider
 * definitions are keyed by type and by provider key, not by Module, so without this grouping there would
 * be nothing to distribute them by -- a package-wide list would have to be delivered to the union of
 * every Module's Areas, loading a Module's Client code where the Module itself is not eligible.
 *
 * A Module has at most one Controller, as the live Controller projection holds exactly one per Module.
 *
 * Calendar adapters sit beside the Modules rather than inside them: they are resolved by their type
 * wherever a Widget renders, and no Area holds a different set. They are stated here so a package has one
 * Client entrypoint, and the projection flattens them. Media sources are held the same way: the Media
 * picker lists those whose Module is active in the Area it is open in.
 */
export type PhiModuleClientContribution = {
  moduleId: PhiRuntimeModuleId;
  /** Made with `next/dynamic(() => import(...))`, so the server render preloads its chunks. */
  Controller?: PhiRuntimeModuleControllerClient;
  renderClients?: ReadonlyArray<readonly [string, PhiRuntimeModuleRenderClient]>;
  /**
   * The Module's UI provider, made with `next/dynamic`, when its Server catalog entry says
   * `uiProvider: true`. Loaded around the Module's own nodes where they render, never site-wide.
   */
  uiProvider?: PhiRuntimeModuleUiProvider;
  dataProviders?: readonly PhiRuntimeModuleDataProviderClientDefinition[];
  /**
   * The Module's payment checkout adapters, matching `paymentCheckoutAdapters` of its definition. Per
   * Module, not per package: an adapter is addressed by Module id and key, and loads only where that
   * Module is active. `load` is a lazy `import()`.
   */
  paymentCheckoutAdapters?: readonly PhiPaymentCheckoutAdapterClientDefinition[];
};

export type PhiModuleClientContributions = {
  modules: readonly PhiModuleClientContribution[];
  calendarAdapters?: readonly PhiRuntimeModuleCalendarAdapterClientDefinition[];
  /** Media sources, beside the Calendar adapters for the same reason: the picker resolves them by key. */
  mediaSources?: readonly PhiMediaSourceClientDefinition[];
};

export function definePhiModuleClientContributions(
  contributions: PhiModuleClientContributions,
): PhiModuleClientContributions {
  const seen = new Set<PhiRuntimeModuleId>();
  for (const contribution of contributions.modules) {
    if (seen.has(contribution.moduleId)) {
      throw new Error(`Duplicate Client contribution for runtime module "${contribution.moduleId}".`);
    }
    seen.add(contribution.moduleId);
  }
  return contributions;
}
