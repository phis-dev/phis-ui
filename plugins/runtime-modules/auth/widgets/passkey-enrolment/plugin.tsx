import type { PhiCmsServerWidgetPlugin } from "../../../../../types";
import { PHI_AUTH_PASSKEY_ENROLMENT_WIDGET_DEFINITION, type PhiAuthPasskeyEnrolmentWidgetConfig } from "./config";
import { PhiAuthPasskeyEnrolmentWidget } from "./server";

export const PHI_AUTH_PASSKEY_ENROLMENT_WIDGET_PLUGIN: PhiCmsServerWidgetPlugin<PhiAuthPasskeyEnrolmentWidgetConfig> = {
  ...PHI_AUTH_PASSKEY_ENROLMENT_WIDGET_DEFINITION,
  render: ({ runtime, config }) => <PhiAuthPasskeyEnrolmentWidget runtime={runtime} config={config} />,
};
