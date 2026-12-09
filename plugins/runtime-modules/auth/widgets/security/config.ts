import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import type { PhiCmsPaddingOnlyWidgetConfig } from "../../../../../components/widgets/config/helpers";
import { parsePhiPaddingOnlyWidgetConfig } from "../../../../../components/widgets/config/helpers";

export type PhiAuthSecurityWidgetConfig = PhiCmsPaddingOnlyWidgetConfig;

export function parsePhiAuthSecurityWidgetConfig(
  rawConfig: Record<string, unknown> | null | undefined,
): PhiAuthSecurityWidgetConfig {
  return parsePhiPaddingOnlyWidgetConfig(rawConfig);
}

export const PHI_AUTH_SECURITY_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("auth-security"),
  typeKey: "auth-security",
  slotSizePolicy: "intrinsic",
  title: "Account Security",
  description: "Authenticated self-service for factors, linked identities, and recovery.",
  category: "account",
  tags: ["auth", "security", "totp"],
  icon: "antd:safety-certificate",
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
  | "fields"
  | "parseConfig"
>;
