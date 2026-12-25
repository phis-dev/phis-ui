import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import type { PhiCmsPaddingOnlyWidgetConfig } from "../../../../../components/widgets/config/helpers";
import { parsePhiPaddingOnlyWidgetConfig } from "../../../../../components/widgets/config/helpers";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

export type PhiAuthSecurityWidgetConfig = PhiCmsPaddingOnlyWidgetConfig & {
  signalRoutes: ReturnType<typeof readPhiConfigSignalRoutes>;
};

export function parsePhiAuthSecurityWidgetConfig(
  rawConfig: Record<string, unknown> | null | undefined,
): PhiAuthSecurityWidgetConfig {
  return {
    ...parsePhiPaddingOnlyWidgetConfig(rawConfig),
    signalRoutes: readPhiConfigSignalRoutes(rawConfig ?? {}),
  };
}

export const PHI_AUTH_SECURITY_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("auth-security"),
  typeKey: "auth-security",
  /*
   * As wide as its room, as the Widgets beside it on the Security page are. It was as wide as its content,
   * and its card's heading -- a title and a button that do not wrap -- is wider than a phone: the card ran
   * past the section it stands in and was cut off there. In its room the title shortens instead.
   */
  slotSizePolicy: "fill-inline",
  title: "Account Security",
  description: "The signed-in account's authenticator apps: listed, removed, and a new one asked for.",
  category: "account",
  tags: ["auth", "security", "totp"],
  icon: "antd:safety-certificate",
  runtimeSignals: {
    emits: [
      /*
       * Adding one is asked for, not done here: the Page routes this to its enrolment dialog
       * (`nodes.dialog`), where the QR code and the confirm Form are.
       */
      { id: "addAuthenticator", action: "activate", valueType: "none" },
      // An authenticator was removed; the Page routes this to what else depends on the factors.
      { id: "changed", action: "activate", valueType: "none" },
    ],
    listens: [
      // Read the list again -- after the dialog confirmed a new one.
      { id: "reload", channel: "reload", action: "activate", valueType: "none" },
    ],
  },
  fields: [],
  parseConfig: parsePhiAuthSecurityWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiAuthSecurityWidgetConfig>,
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
