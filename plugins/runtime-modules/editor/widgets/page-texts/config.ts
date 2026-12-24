import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPluginDefinition } from "../../../../../types/cms-plugins";

export type PhiEditorPageTextsWidgetConfig = Record<string, never>;

export const PHI_EDITOR_PAGE_TEXTS_WIDGET_DEFINITION: PhiCmsWidgetPluginDefinition<PhiEditorPageTextsWidgetConfig> = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("editor-page-texts"),
  typeKey: "editor-page-texts",
  title: "Page texts",
  description: "A Page in its own layout with its texts and images editable.",
  category: "workspace",
  iconFamily: "content",
  slotSizePolicy: "fill",
  fields: [],
  parseConfig: () => ({}),
};
