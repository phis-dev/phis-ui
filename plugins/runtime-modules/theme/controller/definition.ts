import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  type PhiSignalRouteSet,
} from "../../../../types/signals";
import type { PhiRuntimeControllerDefinition } from "../../../../types/cms-plugins";
import type { PhiControlOption } from "../../../../components/controls/phi-control-options";
import { PHI_THEME_CONTROLLER_KEY,
  PHI_THEME_CONTROLLER_PLUGIN_KEY } from "./address";
import { PHI_THEME_SIGNAL_CHANNELS } from "./signals";
import type { PhiHistoryLabels } from "../../../../components/widgets/label-types/history";
import type { PhiReleaseLabels } from "../../../../components/widgets/label-types/release";
import type { PhiThemeSelectLabels } from "../../../../components/widgets/label-types/theme-select";
import { readPhiConfigSignalRoutes } from "../../../../components/widgets/config/signal-routes-config";

/**
 * Whom the Controller states its history into: the undo and redo commands of the Page that shows them.
 * The Area runs this Controller; the Theme Page names its toolbar while it is shown (`controllerSettings`),
 * and anywhere else the history is kept and told to nobody.
 */
export type PhiThemeRuntimeControllerConfig = {
  signalRoutes: PhiSignalRouteSet | null;
};

/**
 * The Sets this Site offers, worked out on the server where the installed Modules are known.
 *
 * The Controller restates the Set select's options whenever the stored Theme changes, and it replaces
 * the whole list, so it is the same list the Page tree drew (set-options.ts): a Theme is site-wide, and
 * the Sets are read from what is installed, not from what this Area switched on.
 */
export type PhiThemeRuntimeControllerPreload = {
  setOptions: PhiControlOption[];
  /** What the Set select's Site entries say about themselves, which the Controller states again as the Theme changes. */
  selectLabels: PhiThemeSelectLabels;
  /** What the Theme history says about its steps, in the author's language. */
  historyLabels: PhiHistoryLabels;
  /** What submitting for release and withdrawing say. */
  releaseLabels: PhiReleaseLabels;
};

function parsePhiThemeRuntimeControllerConfig(raw: Record<string, unknown>): PhiThemeRuntimeControllerConfig {
  return { signalRoutes: readPhiConfigSignalRoutes(raw) };
}

export const PHI_THEME_RUNTIME_CONTROLLER_DEFINITION = {
  kind: "controller",
  pluginKey: PHI_THEME_CONTROLLER_PLUGIN_KEY,
  key: PHI_THEME_CONTROLLER_KEY,
  title: "Theme Controller",
  description: "Headless controller for builder brand theme drafts, preview mode, revision state, and theme commands.",
  iconFamily: "theme",
  allowedMountScopes: ["area"],
  runtimeSignals: {
    emits: [
      {
        id: "brandTheme",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.brandTheme,
      },
      {
        id: "draftStatus",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.revisionsDraftStatus,
      },
      {
        id: "presetSelection",
        action: "change",
        valueType: "string",
      },
      {
        id: "presetOptions",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.controlOptions,
      },
      // Whether the toolbar offers Withdraw: the Theme is submitted.
      { id: "withdrawVisible", action: "change", valueType: "boolean" },
      { id: "undoEnabled", action: "change", valueType: "boolean" },
      { id: "redoEnabled", action: "change", valueType: "boolean" },
      // What the next undo and redo would move, as the buttons' tooltips name it.
      { id: "undoTooltip", action: "change", valueType: "string" },
      { id: "redoTooltip", action: "change", valueType: "string" },
    ],
    listens: [
      {
        id: "brandTheme",
        channel: PHI_THEME_SIGNAL_CHANNELS.brandTheme,
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.brandTheme,
      },
      {
        id: "presetSelect",
        channel: PHI_THEME_SIGNAL_CHANNELS.presetSelect,
        action: "change",
        valueType: "string",
      },
      {
        id: "command",
        channel: PHI_THEME_SIGNAL_CHANNELS.command,
        action: "activate",
        valueType: "string",
      },
      // A Draft Status Widget asking, on mount, for the state; answered to it alone.
      {
        id: "draftStatus",
        channel: PHI_THEME_SIGNAL_CHANNELS.draftStatus,
        action: "activate",
        valueType: "none",
      },
    ],
  },
  defaultConfig: {},
  parseConfig: parsePhiThemeRuntimeControllerConfig,
} satisfies PhiRuntimeControllerDefinition<PhiThemeRuntimeControllerConfig, PhiThemeRuntimeControllerPreload>;
