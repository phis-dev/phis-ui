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
 *   beside it) and says that there is something to confirm (`ready`), which the dialog's footer waits for. Unmounted before it heard the confirmation (`confirmed`), it deletes that pending factor
 *   again -- Cancel, Escape and the close button alike, which is the only cancel Core has.
 * - `recovery-codes` shows the codes the confirmation answered (`confirmed`, the Form's result), once.
 * - `regenerate` is the button that asks Core for a new set of recovery codes, with the proof Core asks
 *   first (`proof/step.tsx`). The answer goes on to a `recovery-codes` view (`recoveryCodes`), whose dialog
 *   it opens (`recovery`); the list reads again (`changed`) and this dialog closes (`done`).
 *
 * The code itself is the confirm Form's (`auth/totp-confirm`): a Form field, submitted through its handler,
 * so this Widget draws no input and no button. The dialogs around both are the Page's (`nodes.dialog`).
 */
const PHI_AUTH_TOTP_ENROLMENT_VIEWS = ["setup", "recovery-codes", "regenerate"] as const;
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
    view: raw.view === "recovery-codes" || raw.view === "regenerate" ? raw.view : "setup",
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
      // There is a factor to confirm: the dialog's submit is greyed out until this.
      { id: "ready", action: "change", valueType: "boolean" },
      // A new set of recovery codes, to the view that shows them.
      { id: "recoveryCodes", action: "activate", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult },
      // ...the dialog they stand in opened,
      { id: "recovery", action: "activate", valueType: "none" },
      // ...the list of codes read again,
      { id: "changed", action: "activate", valueType: "none" },
      // ...and the dialog the button stands in closed.
      { id: "done", action: "close", valueType: "none" },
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
        { value: "regenerate", label: "New recovery codes" },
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
