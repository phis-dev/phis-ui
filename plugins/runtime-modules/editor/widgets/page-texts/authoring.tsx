"use client";

import type { PhiCmsBuilderWidgetPlugin } from "../../../../../types/cms-plugins";
import { PHI_EDITOR_PAGE_TEXTS_WIDGET_DEFINITION, type PhiEditorPageTextsWidgetConfig } from "./config";

/** On the Builder canvas it is its name: what it shows is the Site's own Pages, read for the person looking. */
export const PHI_EDITOR_PAGE_TEXTS_WIDGET_BUILDER_PLUGIN: PhiCmsBuilderWidgetPlugin<PhiEditorPageTextsWidgetConfig> = {
  ...PHI_EDITOR_PAGE_TEXTS_WIDGET_DEFINITION,
};
