import type { PhiCmsServerWidgetPlugin } from "../../../../../types";
import { PHI_AUTH_TOTP_ENROLMENT_WIDGET_DEFINITION, type PhiAuthTotpEnrolmentWidgetConfig } from "./config";
import { PhiAuthTotpEnrolmentWidget } from "./server";

export const PHI_AUTH_TOTP_ENROLMENT_WIDGET_PLUGIN: PhiCmsServerWidgetPlugin<PhiAuthTotpEnrolmentWidgetConfig> = {
  ...PHI_AUTH_TOTP_ENROLMENT_WIDGET_DEFINITION,
  render: ({ runtime, config }) => <PhiAuthTotpEnrolmentWidget runtime={runtime} config={config} />,
};
