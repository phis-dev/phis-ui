"use client";

import { PHI_INTRA_RUNTIME_MODULE_ID } from "./ids";
import { createPhiAreaBaseRuntimeModuleAuthoringClient } from "../area-base-authoring";

export const PhiIntraRuntimeModuleAuthoringClient =
  createPhiAreaBaseRuntimeModuleAuthoringClient(PHI_INTRA_RUNTIME_MODULE_ID);
