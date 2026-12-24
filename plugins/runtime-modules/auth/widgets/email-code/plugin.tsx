import type { PhiCmsServerWidgetPlugin } from "../../../../../types";
import { PHI_AUTH_EMAIL_CODE_WIDGET_DEFINITION, type PhiAuthEmailCodeWidgetConfig } from "./config";
import { PhiAuthEmailCodeWidget } from "./server";

export const PHI_AUTH_EMAIL_CODE_WIDGET_PLUGIN: PhiCmsServerWidgetPlugin<PhiAuthEmailCodeWidgetConfig> = {
  ...PHI_AUTH_EMAIL_CODE_WIDGET_DEFINITION,
  render: ({ runtime, config }) => <PhiAuthEmailCodeWidget runtime={runtime} config={config} />,
};
