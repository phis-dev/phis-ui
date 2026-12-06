"use client";

import { useEffect, useMemo } from "react";

import type {
  PhiRuntimeModuleControllerClientProps,
} from "../../types";
import {
  parsePhiRuntimeControllerConfig,
  resolvePhiRuntimeControllerMount,
  resolvePhiRuntimeControllerSignalScope,
  type PhiAnyRuntimeControllerPlugin,
} from "../../plugins/registries/runtime-controller-core";
import { registerPhiSignalInstance } from "./runtime-signal-registry";
import { usePhiSignalRuntimePartition } from "./runtime-signal-partition";
import {
  mergePhiRuntimeControllerConfigOverlay,
  usePhiRuntimeControllerConfigOverlay,
} from "./runtime-controller-config-overlays";

/*
 * What mounting reads of a Controller: who it is, where it may run, its config and how it renders. The signals it
 * declares are the Builder's and the server's, so a Controller that runs on every Page need not carry them.
 */
export type PhiMountedRuntimeControllerProps = PhiRuntimeModuleControllerClientProps & {
  plugin: Pick<
    PhiAnyRuntimeControllerPlugin,
    "pluginKey" | "key" | "flags" | "allowedMountScopes" | "defaultConfig" | "parseConfig" | "renderController"
  >;
};

export function PhiMountedRuntimeController({
  plugin,
  setting,
  runtime,
  context,
  preloadDataByAddress,
}: PhiMountedRuntimeControllerProps) {
  const signalPartition = usePhiSignalRuntimePartition();
  const { instanceKey, address } = resolvePhiRuntimeControllerMount(plugin, setting);
  // What the shown Page tells this Controller, when the Area runs it (runtime-controller-config-overlays).
  const pageConfig = usePhiRuntimeControllerConfigOverlay(address);
  const parsedConfig = useMemo(
    () => parsePhiRuntimeControllerConfig(plugin, mergePhiRuntimeControllerConfigOverlay(setting.config, pageConfig)),
    [pageConfig, plugin, setting.config],
  );
  const preloadData = preloadDataByAddress?.[address] ?? null;

  useEffect(() => {
    return registerPhiSignalInstance(signalPartition, {
      address,
      scope: resolvePhiRuntimeControllerSignalScope(setting.mountScope),
      context: context ?? undefined,
    });
  }, [address, context, setting.mountScope, signalPartition]);

  return plugin.renderController({
    key: plugin.key,
    instanceKey,
    address,
    mountScope: setting.mountScope,
    runtime,
    config: parsedConfig,
    preloadData,
  });
}
