import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../../types/signals";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

/**
 * What an authenticator app being added needs shown, and nothing it asks for.
 *
 * Two views of one enrolment, each in the dialog it belongs to:
 * - `setup` starts the enrolment when it mounts (Core creates a pending factor), shows the QR code and the
 *   key to type instead, and hands the pending factor's id on (`enrolment`, the values of the confirm Form
 *   beside it). Unmounted before it heard the confirmation (`confirmed`), it deletes that pending factor
 *   again -- Cancel, Escape and the close button alike, which is the only cancel Core has.
 * - `recovery-codes` shows the codes the confirmation answered (`confirmed`, the Form's result), once.
 *
 * The code itself is the confirm Form's (`auth/totp-confirm`): a Form field, submitted through its handler,
 * so this Widget draws no input and no button. The dialogs around both are the Page's (`nodes.dialog`).
 */
const PHI_AUTH_TOTP_ENROLMENT_VIEWS = ["setup", "recovery-codes"] as const;
type PhiAuthTotpEnrolmentView = (typeof PHI_AUTH_TOTP_ENROLMENT_VIEWS)[number];

export type PhiAuthTotpEnrolmentWidgetConfig = {
  view: PhiAuthTotpEnrolmentView;
  signalRoutes: ReturnType<typeof readPhiConfigSignalRoutes>;
};

function parsePhiAuthTotpEnrolmentWidgetConfig(
  rawConfig: Record<string, unknown> | null | undefined,
): PhiAuthTotpEnrolmentWidgetConfig {
  const raw = rawConfig ?? {};
  return {
    view: raw.view === "recovery-codes" ? "recovery-codes" : "setup",
    signalRoutes: readPhiConfigSignalRoutes(raw),
  };
}

export const PHI_AUTH_TOTP_ENROLMENT_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("auth-totp-enrolment"),
  typeKey: "auth-totp-enrolment",
  slotSizePolicy: "fill-inline",
  title: "Authenticator Enrolment",
  description: "Shows an authenticator app being added: its QR code and key, then the recovery codes.",
  category: "account",
  tags: ["auth", "security", "totp"],
  icon: "antd:safety-certificate",
  runtimeSignals: {
    emits: [
      // The pending factor's id, as the values of the confirm Form (`{ values: { factorId } }`), once it is there.
      { id: "enrolment", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues },
    ],
    listens: [
      // The confirm Form's answer: the enrolment is no longer pending, and these are the recovery codes.
      {
        id: "confirmed",
        channel: "submit",
        action: "activate",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult,
      },
    ],
  },
  fields: [
    {
      key: "view",
      type: "choice",
      label: "View",
      options: [
        { value: "setup", label: "Set up" },
        { value: "recovery-codes", label: "Recovery codes" },
      ],
    },
  ],
  defaultConfig: { view: "setup" },
  parseConfig: parsePhiAuthTotpEnrolmentWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiAuthTotpEnrolmentWidgetConfig>,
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
  | "defaultConfig"
  | "parseConfig"
>;
