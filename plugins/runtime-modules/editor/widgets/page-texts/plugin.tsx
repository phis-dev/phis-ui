import type { PhiCmsRuntimeWidgetPlugin } from "../../../../../types/cms-plugins";
import { PhiEditorPagesWorkspaceWidget } from "../../pages-workspace/workspace.server";
import { PHI_EDITOR_PAGE_TEXTS_WIDGET_DEFINITION, type PhiEditorPageTextsWidgetConfig } from "./config";

export const PHI_EDITOR_PAGE_TEXTS_WIDGET_PLUGIN: PhiCmsRuntimeWidgetPlugin<PhiEditorPageTextsWidgetConfig> = {
  ...PHI_EDITOR_PAGE_TEXTS_WIDGET_DEFINITION,
  render: ({ runtime, registry }) => {
    if (!registry) {
      throw new Error("The Pages workspace requires the resolved runtime registry.");
    }
    return <PhiEditorPagesWorkspaceWidget runtime={runtime} registry={registry} />;
  },
};
