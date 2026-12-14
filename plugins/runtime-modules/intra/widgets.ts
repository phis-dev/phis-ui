import type { PhiRuntimeModuleWidgetDefinition } from "../contracts";
import { definePhiFirstPartyWidget } from "../contracts";
import { PHI_INTRA_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION } from "../../../components/widgets/config/secret-instance-actions";
import { PHI_INTRA_RUNTIME_MODULE_ID } from "./ids";

/**
 * The Internal base Module's one Widget: the dialogs of its Credentials Page. The Admin's Widget
 * (`admin/widgets.ts`) is the same implementation under the Admin's type; a Widget type has one owner.
 */
export const PHI_INTRA_RUNTIME_MODULE_WIDGETS: readonly PhiRuntimeModuleWidgetDefinition[] = [
  definePhiFirstPartyWidget({
    definition: PHI_INTRA_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION,
    ownerModuleId: PHI_INTRA_RUNTIME_MODULE_ID,
    // It draws nothing until a row's action opens a dialog: the Builder draws the house placeholder.
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/secret-instance-actions/plugin").then((module) => module.PHI_INTRA_SECRET_INSTANCE_ACTIONS_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/secret-instance-actions/plugin").then((module) => module.PHI_INTRA_SECRET_INSTANCE_ACTIONS_WIDGET_PLUGIN),
  }),
] as const;
