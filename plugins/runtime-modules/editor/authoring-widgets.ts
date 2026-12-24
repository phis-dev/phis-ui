"use client";

import {
  createPhiAuthoringWidgetModule,
  definePhiAuthoringWidgetModuleLoader,
} from "../client-authoring-widget-module";
import { PHI_EDITOR_PAGE_TEXTS_WIDGET_DEFINITION } from "./widgets/page-texts/config";

export default createPhiAuthoringWidgetModule([
  definePhiAuthoringWidgetModuleLoader(
    PHI_EDITOR_PAGE_TEXTS_WIDGET_DEFINITION,
    () => import("./widgets/page-texts/authoring").then((module) => module.PHI_EDITOR_PAGE_TEXTS_WIDGET_BUILDER_PLUGIN),
  ),
]);
