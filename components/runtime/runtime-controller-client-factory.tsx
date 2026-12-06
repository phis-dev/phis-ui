"use client";

import type { PhiRuntimeModuleControllerClientProps } from "../../types";
import { PhiMountedRuntimeController, type PhiMountedRuntimeControllerProps } from "./mounted-runtime-controller";

export function createPhiRuntimeControllerClient(
  plugin: PhiMountedRuntimeControllerProps["plugin"],
) {
  return function PhiRuntimeModuleControllerClient(
    props: PhiRuntimeModuleControllerClientProps,
  ) {
    return <PhiMountedRuntimeController {...props} plugin={plugin} />;
  };
}
