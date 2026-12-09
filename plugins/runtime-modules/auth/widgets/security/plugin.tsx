import type { PhiCmsServerWidgetPlugin } from "../../../../../types";
import { PHI_AUTH_SECURITY_WIDGET_DEFINITION, type PhiAuthSecurityWidgetConfig } from "./config";
import { PhiAuthSecurityWidget } from "./server";

export const PHI_AUTH_SECURITY_WIDGET_PLUGIN: PhiCmsServerWidgetPlugin<PhiAuthSecurityWidgetConfig> = {
  ...PHI_AUTH_SECURITY_WIDGET_DEFINITION,
  render: ({ runtime, config }) => <PhiAuthSecurityWidget runtime={runtime} config={config} />,
};
