"use client";

import {
  createElement,
  Suspense,
  type ComponentType,
  type ReactNode,
} from "react";

import type { PhiSlotChildSizing } from "../../plugins/runtime/slot-size-policy";
import {
  createPhiRuntimeModuleClientManifestContext,
  extendPhiRuntimeModuleClientManifest,
} from "./runtime-module-client-manifest-context";

export type PhiRuntimeModuleRenderClientProps = Readonly<Record<string, unknown>>;
/**
 * A Render Client as a manifest holds it: a component made with `next/dynamic(() => import(...))`.
 *
 * Not a loader behind `React.lazy`. A Render Client renders during the server render, and a literal
 * `dynamic()` call is entered into the route's loadable manifest, so the server writes a preload hint
 * for exactly the chunks of the Clients a page renders. A lazy loader's chunk was only requested once
 * hydration reached the Widget, one round of requests after the page's own scripts.
 */
export type PhiRuntimeModuleRenderClient = ComponentType<PhiRuntimeModuleRenderClientProps>;
export type PhiRuntimeModuleRenderClientManifest = ReadonlyMap<string, PhiRuntimeModuleRenderClient>;

const renderClientManifest = createPhiRuntimeModuleClientManifestContext<
  PhiRuntimeModuleRenderClientManifest
>("Runtime Render Client manifest is not mounted.");

/** Types a Client whose props are narrower than the manifest's; the host passes what the server sent. */
export function definePhiRuntimeModuleRenderClient<TProps extends object>(
  Client: ComponentType<TProps>,
): PhiRuntimeModuleRenderClient {
  return Client as unknown as PhiRuntimeModuleRenderClient;
}

export function createPhiRuntimeModuleRenderClientManifest(
  entries: ReadonlyArray<readonly [string, PhiRuntimeModuleRenderClient]>,
): PhiRuntimeModuleRenderClientManifest {
  return extendPhiRuntimeModuleRenderClientManifest(new Map(), entries);
}

export function extendPhiRuntimeModuleRenderClientManifest(
  base: PhiRuntimeModuleRenderClientManifest,
  entries: ReadonlyArray<readonly [string, PhiRuntimeModuleRenderClient]>,
): PhiRuntimeModuleRenderClientManifest {
  return extendPhiRuntimeModuleClientManifest(
    base,
    entries,
    (type) => `Duplicate Runtime Render Client for "${type}".`,
  );
}

export const PhiRuntimeModuleRenderClientManifestProvider = renderClientManifest.Provider;
/** The manifest the nearest boundary or Module door provides, or null; a door extends it. */
export const useOptionalPhiRuntimeModuleRenderClientManifest = renderClientManifest.useOptionalManifest;

/**
 * A Render Client by key, or none.
 *
 * `PhiRuntimeModuleRenderClientHost` throws when a key is missing, which is right for a Widget: the
 * page asked for a type its Area does not carry, and there is nothing sensible to draw. A Client picked
 * by configuration is a different case -- a Site may name a renderer whose Module has since been
 * switched off -- and that reads better as a message in the block than as a broken page.
 */
export function usePhiRuntimeModuleRenderClient(type: string | null | undefined) {
  const manifest = renderClientManifest.useOptionalManifest();
  return type ? manifest?.get(type) ?? null : null;
}

export function PhiRuntimeModuleRenderClientHost(props: {
  type: string;
  componentProps: PhiRuntimeModuleRenderClientProps;
  fallback?: ReactNode;
  slotChildSizing?: PhiSlotChildSizing | null;
}) {
  const { type, componentProps, fallback = null } = props;
  const manifest = renderClientManifest.useManifest();
  const Client = manifest.get(type);

  if (!Client) {
    throw new Error(`Runtime Render Client loader for "${type}" is not available in this Area.`);
  }

  return (
    <Suspense fallback={fallback}>
      {createElement(Client, componentProps)}
    </Suspense>
  );
}
