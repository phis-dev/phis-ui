import type { PhiCmsServerWidgetPlugin } from "../../../../../types";
import { PHI_AUTH_PASSKEY_PROOF_WIDGET_DEFINITION, type PhiAuthPasskeyProofWidgetConfig } from "./config";
import { PhiAuthPasskeyProofWidget } from "./server";

export const PHI_AUTH_PASSKEY_PROOF_WIDGET_PLUGIN: PhiCmsServerWidgetPlugin<PhiAuthPasskeyProofWidgetConfig> = {
  ...PHI_AUTH_PASSKEY_PROOF_WIDGET_DEFINITION,
  render: ({ runtime, config }) => <PhiAuthPasskeyProofWidget runtime={runtime} config={config} />,
};
