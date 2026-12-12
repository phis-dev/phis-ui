"use client";

import { PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION } from "./widgets/secret-instance-actions/config";
import {
  createPhiAuthoringWidgetModule,
  definePhiAuthoringWidgetModuleLoader,
} from "../client-authoring-widget-module";

/** The dialogs have no settings and nothing to draw before an action opens one, so the definition is all. */
export default createPhiAuthoringWidgetModule([
  definePhiAuthoringWidgetModuleLoader(
    PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION,
    () => Promise.resolve(PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION),
  ),
]);
