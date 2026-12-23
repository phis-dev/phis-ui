import {
  PHI_SIGNAL_VALUE_SCHEMAS,
  type PhiSignalRouteSet,
} from "../../../../types/signals";
import type { PhiRuntimeControllerDefinition } from "../../../../types/cms-plugins";
import { PHI_REVISIONS_CONTROLLER_KEY,
  PHI_REVISIONS_CONTROLLER_PLUGIN_KEY } from "../controller/address";
import { readPhiConfigSignalRoutes } from "../../../../components/widgets/config/signal-routes-config";

/**
 * Whom the Controller answers into: the history Table and the delete-Area dialog. The Revisions Page
 * holds them and says so (`controllerSettings`); the Area runs this Controller on every Builder Page,
 * and on one that names nothing it feeds nothing.
 */
export type PhiRevisionsControllerConfig = {
  signalRoutes: PhiSignalRouteSet | null;
};

export const PHI_REVISIONS_RUNTIME_CONTROLLER_DEFINITION = {
  kind: "controller",
  pluginKey: PHI_REVISIONS_CONTROLLER_PLUGIN_KEY,
  key: PHI_REVISIONS_CONTROLLER_KEY,
  title: "Revisions Controller",
  description: "Module owner for revision scope, history, restore, deletion, and status coordination.",
  iconFamily: "revisions",
  allowedMountScopes: ["area"],
  runtimeSignals: {
    emits: [
      {
        id: "bindingParamsChange",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableBindingParams,
      },
      {
        id: "draftStatus",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.revisionsDraftStatus,
      },
      { id: "deleteAreaWarning", action: "change", valueType: "string" },
      /* The Area key the dialog shows to be typed, and its confirm button, awake only while it matches. */
      { id: "deleteAreaKey", action: "change", valueType: "string" },
      { id: "deleteAreaConfirmEnabled", action: "change", valueType: "boolean" },
      { id: "deleteAreaOpen", action: "activate", valueType: "none" },
      { id: "deleteAreaClose", action: "close", valueType: "none" },
      /* The history is out of date once an Area is cleared: every revision it listed is gone. */
      { id: "historyReload", action: "activate", valueType: "none" },
    ],
    listens: [{
      id: "tableMutation",
      channel: "mutation",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableMutation,
    }, {
      id: "bindingParamsChange",
      channel: "bindingParams",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableBindingParams,
    }, {
      id: "areaSelection",
      channel: "areaSelection",
      action: "change",
      valueType: "string",
    }, {
      /*
       * The Builder's toolbar used to carry `restorePreset` beside its everyday commands, where the one
       * irreversible act in the workspace sat one button away from "undo". It lives here instead,
       * because this is where a Site's stored history is looked at and thrown away.
       */
      id: "command",
      channel: "command",
      action: "activate",
      valueType: "string",
    }, {
      /* The typed Area key, handed over by the delete Form in signal mode rather than a gateway. */
      id: "formValues",
      channel: "formValues",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
    }, {
      /* The same Form's values while the key is typed (`valuesChange`), for the confirm button. */
      id: "deleteAreaTyped",
      channel: "deleteAreaTyped",
      action: "change",
      valueType: "json",
      valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues,
    }],
  },
  defaultConfig: { signalRoutes: null },
  parseConfig: (raw: Record<string, unknown>): PhiRevisionsControllerConfig => ({
    signalRoutes: readPhiConfigSignalRoutes(raw),
  }),
} satisfies PhiRuntimeControllerDefinition<PhiRevisionsControllerConfig>;
