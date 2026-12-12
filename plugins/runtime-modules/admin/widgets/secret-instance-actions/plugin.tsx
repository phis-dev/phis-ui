import type { PhiCmsServerWidgetPlugin } from "../../../../../types";
import {
  PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION,
  type PhiSecretInstanceActionsWidgetConfig,
} from "./config";
import { PhiSecretInstanceActionsWidget } from "./server";

export const PHI_SECRET_INSTANCE_ACTIONS_WIDGET_PLUGIN: PhiCmsServerWidgetPlugin<PhiSecretInstanceActionsWidgetConfig> = {
  ...PHI_SECRET_INSTANCE_ACTIONS_WIDGET_DEFINITION,
  render: ({ config, runtime }) => <PhiSecretInstanceActionsWidget config={config} runtime={runtime} />,
};
