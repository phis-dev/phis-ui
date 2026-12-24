import type { PhiCmsServerWidgetPlugin } from "../../../../../types";
import { PHI_WELL_KNOWN_ACTIONS_WIDGET_DEFINITION, type PhiWellKnownActionsWidgetConfig } from "./config";
import { PhiWellKnownActionsWidget } from "./server";

export const PHI_WELL_KNOWN_ACTIONS_WIDGET_PLUGIN: PhiCmsServerWidgetPlugin<PhiWellKnownActionsWidgetConfig> = {
  ...PHI_WELL_KNOWN_ACTIONS_WIDGET_DEFINITION,
  render: ({ config, runtime }) => <PhiWellKnownActionsWidget config={config} runtime={runtime} />,
};
