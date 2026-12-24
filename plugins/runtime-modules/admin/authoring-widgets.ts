"use client";

import { PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION } from "../../../components/widgets/config/secret-instance-actions";
import {
  createPhiAuthoringWidgetModule,
  definePhiAuthoringWidgetModuleLoader,
} from "../client-authoring-widget-module";
import { PHI_WELL_KNOWN_ACTIONS_WIDGET_DEFINITION } from "./widgets/well-known-actions/config";

/** The dialogs have no settings and nothing to draw before an action opens one, so the definition is all. */
export default createPhiAuthoringWidgetModule([
  definePhiAuthoringWidgetModuleLoader(
    PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION,
    () => Promise.resolve(PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION),
  ),
  definePhiAuthoringWidgetModuleLoader(
    PHI_WELL_KNOWN_ACTIONS_WIDGET_DEFINITION,
    () => Promise.resolve(PHI_WELL_KNOWN_ACTIONS_WIDGET_DEFINITION),
  ),
]);
