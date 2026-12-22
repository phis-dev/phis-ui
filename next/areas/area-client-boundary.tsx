"use client";

import type { ComponentProps, ReactNode } from "react";
import { PhiNextRuntimeModuleClientBoundary } from "../runtime-module-client-boundary";
import { PhiSiteModuleClientDoorsProvider } from "../../components/runtime/runtime-module-client-doors";
import type { PhiSiteModuleClientContributions } from "../../plugins/runtime-modules/site-modules-client";

type PhiAreaClientManifests = Omit<
  ComponentProps<typeof PhiNextRuntimeModuleClientBoundary>,
  "children" | "authoringManifest"
>;

/**
 * The Client boundary of an Area that renders only what its trees use: the Area's first-party
 * manifests, and the Site's own Modules as doors.
 */
export function createPhiAreaClientBoundary(
  manifests: PhiAreaClientManifests,
  siteModules: PhiSiteModuleClientContributions,
) {
  return function PhiAreaRuntimeModuleClientBoundary({ children }: { children: ReactNode }) {
    return (
      <PhiNextRuntimeModuleClientBoundary {...manifests}>
        <PhiSiteModuleClientDoorsProvider doors={siteModules.doors}>{children}</PhiSiteModuleClientDoorsProvider>
      </PhiNextRuntimeModuleClientBoundary>
    );
  };
}
