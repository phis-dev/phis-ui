"use client";

import { createElement } from "react";

import type { PhiRuntimeControllerPlugin } from "../../../../types";
import { createPhiRuntimeControllerClient } from "../../../../components/runtime/runtime-controller-client-factory";
import { PhiThemeControllerRuntime } from "./runtime";
import {
  PHI_THEME_RUNTIME_CONTROLLER_DEFINITION,
  type PhiThemeRuntimeControllerConfig,
  type PhiThemeRuntimeControllerPreload,
} from "./definition";

export const PHI_THEME_RUNTIME_CONTROLLER_PLUGIN = {
  ...PHI_THEME_RUNTIME_CONTROLLER_DEFINITION,
  renderController: ({ runtime, config, preloadData }) => {
    if (!preloadData?.setOptions || !preloadData.selectLabels || !preloadData.historyLabels ||
      !preloadData.releaseLabels) {
      throw new Error("Theme controller preload is missing its Set options, its select labels or its history labels.");
    }
    return createElement(PhiThemeControllerRuntime, {
      runtime,
      config,
      setOptions: preloadData.setOptions,
      selectLabels: preloadData.selectLabels,
      historyLabels: preloadData.historyLabels,
      releaseLabels: preloadData.releaseLabels,
    });
  },
} satisfies PhiRuntimeControllerPlugin<PhiThemeRuntimeControllerConfig, PhiThemeRuntimeControllerPreload>;

export const PhiThemeRuntimeControllerClient = createPhiRuntimeControllerClient(
  PHI_THEME_RUNTIME_CONTROLLER_PLUGIN,
);
