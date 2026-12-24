import type { PhiRuntimeModuleWidgetDefinition } from "../contracts";
import { definePhiFirstPartyWidget } from "../contracts";
import { PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION } from "../../../components/widgets/config/secret-instance-actions";
import { PHI_ADMIN_RUNTIME_MODULE_ID } from "./ids";
import { PHI_WELL_KNOWN_ACTIONS_WIDGET_DEFINITION } from "./widgets/well-known-actions/config";

/**
 * The Admin base Module's Widgets: the dialogs of the Credentials page and of the Well-known files page. The rest of its Settings
 * surface is composed from generic Widgets through the shared Settings page shell, and the General
 * settings form is a registered Runtime Module Form (see forms.ts).
 */
export const PHI_RUNTIME_MODULE_WIDGETS: readonly PhiRuntimeModuleWidgetDefinition[] = [
  definePhiFirstPartyWidget({
    definition: PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION,
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    // It draws nothing until a row's action opens a dialog: the Builder draws the house placeholder.
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/secret-instance-actions/plugin").then((module) => module.PHI_SECRET_INSTANCE_ACTIONS_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/secret-instance-actions/plugin").then((module) => module.PHI_SECRET_INSTANCE_ACTIONS_WIDGET_PLUGIN),
  }),
  definePhiFirstPartyWidget({
    definition: PHI_WELL_KNOWN_ACTIONS_WIDGET_DEFINITION,
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    // It draws nothing until a Table action opens its dialog: the Builder draws the house placeholder.
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/well-known-actions/plugin").then((module) => module.PHI_WELL_KNOWN_ACTIONS_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/well-known-actions/plugin").then((module) => module.PHI_WELL_KNOWN_ACTIONS_WIDGET_PLUGIN),
  }),
] as const;
