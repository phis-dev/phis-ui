import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../../types/signals";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

export type PhiAuthMemberTokenViewWidgetConfig = {
  signalRoutes: ReturnType<typeof readPhiConfigSignalRoutes>;
};

function parsePhiAuthMemberTokenViewWidgetConfig(
  rawConfig: Record<string, unknown> | null | undefined,
): PhiAuthMemberTokenViewWidgetConfig {
  return { signalRoutes: readPhiConfigSignalRoutes(rawConfig ?? {}) };
}

export const PHI_AUTH_MEMBER_TOKEN_VIEW_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("auth-member-token-view"),
  typeKey: "auth-member-token-view",
  slotSizePolicy: "fill-inline",
  title: "Access Token",
  description: "Shows a new access token once, to be copied.",
  category: "account",
  tags: ["auth", "security", "token"],
  icon: "antd:safety-certificate",
  runtimeSignals: {
    listens: [
      // The create Form's answer, which carries the token.
      { id: "issued", channel: "submit", action: "activate", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult },
    ],
  },
  fields: [],
  parseConfig: parsePhiAuthMemberTokenViewWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiAuthMemberTokenViewWidgetConfig>,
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
