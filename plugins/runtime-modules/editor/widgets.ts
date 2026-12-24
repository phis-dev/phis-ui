import { definePhiFirstPartyWidget, type PhiRuntimeModuleWidgetDefinition } from "../contracts";
import { PHI_EDITOR_RUNTIME_MODULE_ID } from "./ids";
import { PHI_EDITOR_PAGE_TEXTS_WIDGET_DEFINITION } from "./widgets/page-texts/config";

export const PHI_EDITOR_RUNTIME_MODULE_WIDGETS: readonly PhiRuntimeModuleWidgetDefinition[] = [
  definePhiFirstPartyWidget({
    definition: PHI_EDITOR_PAGE_TEXTS_WIDGET_DEFINITION,
    ownerModuleId: PHI_EDITOR_RUNTIME_MODULE_ID,
    renderPolicies: { runtime: "custom", preview: "visualPlaceholder", authoring: "custom" },
    loadRuntime: () => import("./widgets/page-texts/plugin").then((module) => module.PHI_EDITOR_PAGE_TEXTS_WIDGET_PLUGIN),
    loadPreview: () => import("./widgets/page-texts/plugin").then((module) => module.PHI_EDITOR_PAGE_TEXTS_WIDGET_PLUGIN),
  }),
];
