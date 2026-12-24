import type { PhiCmsServerWidgetPlugin } from "../../../../../types";
import { PHI_AUTH_MEMBER_TOKEN_VIEW_WIDGET_DEFINITION, type PhiAuthMemberTokenViewWidgetConfig } from "./config";
import { PhiAuthMemberTokenViewWidget } from "./server";

export const PHI_AUTH_MEMBER_TOKEN_VIEW_WIDGET_PLUGIN: PhiCmsServerWidgetPlugin<PhiAuthMemberTokenViewWidgetConfig> = {
  ...PHI_AUTH_MEMBER_TOKEN_VIEW_WIDGET_DEFINITION,
  render: ({ runtime, config }) => <PhiAuthMemberTokenViewWidget runtime={runtime} config={config} />,
};
