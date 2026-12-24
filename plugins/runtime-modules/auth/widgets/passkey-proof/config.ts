import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../../types/signals";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

export type PhiAuthPasskeyProofWidgetConfig = {
  signalRoutes: ReturnType<typeof readPhiConfigSignalRoutes>;
};

function parsePhiAuthPasskeyProofWidgetConfig(
  rawConfig: Record<string, unknown> | null | undefined,
): PhiAuthPasskeyProofWidgetConfig {
  return { signalRoutes: readPhiConfigSignalRoutes(rawConfig ?? {}) };
}

export const PHI_AUTH_PASSKEY_PROOF_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("auth-passkey-proof"),
  typeKey: "auth-passkey-proof",
  slotSizePolicy: "fill-inline",
  title: "Second Factor Confirmation",
  description: "Takes an authenticator code or a passkey for the Form beside it.",
  category: "account",
  tags: ["auth", "security", "token"],
  icon: "antd:safety-certificate",
  runtimeSignals: {
    emits: [
      // The factor given, as the values of the Form beside it (`{ values: { factor } }`).
      { id: "factor", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues },
    ],
    listens: [
      // The Form refused: a passkey challenge is good once, so a new one is asked.
      { id: "rejected", channel: "error", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formError },
    ],
  },
  fields: [],
  parseConfig: parsePhiAuthPasskeyProofWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiAuthPasskeyProofWidgetConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "slotSizePolicy"
  | "title"
  | "description"
  | "category"
  | "tags"
  | "icon"
  | "runtimeSignals"
  | "fields"
  | "parseConfig"
>;
