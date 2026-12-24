import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../../types/signals";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

/**
 * A passkey being added, as the browser makes it: nothing the person types.
 *
 * As it mounts it asks Core for the creation options (`account/passkeys/register/options`) and has the
 * browser create the passkey, then hands what the browser made to the registration Form beside it
 * (`credential`, the Form's values: `{ response }` as JSON text). Until then it says what the browser is
 * waiting for; a prompt that was closed is offered again. The name and the save are the Form's
 * (`auth/passkey-register`), so this Widget draws no input and no save button. It says when there is something
 * to save (`ready`), which the dialog's footer waits for.
 *
 * It also hears the Form's answer (`registered`): with the account's first passkey Core answers recovery
 * codes, and only then does this send them on (`recoveryCodes`) and open the dialog that shows them
 * (`recovery`) -- a later passkey brings none, and nothing opens.
 */
export type PhiAuthPasskeyEnrolmentWidgetConfig = {
  signalRoutes: ReturnType<typeof readPhiConfigSignalRoutes>;
};

function parsePhiAuthPasskeyEnrolmentWidgetConfig(
  rawConfig: Record<string, unknown> | null | undefined,
): PhiAuthPasskeyEnrolmentWidgetConfig {
  return { signalRoutes: readPhiConfigSignalRoutes(rawConfig ?? {}) };
}

export const PHI_AUTH_PASSKEY_ENROLMENT_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("auth-passkey-enrolment"),
  typeKey: "auth-passkey-enrolment",
  slotSizePolicy: "fill-inline",
  title: "Passkey Enrolment",
  description: "Has the browser create a passkey for the signed-in account and hands it to the registration Form.",
  category: "account",
  tags: ["auth", "security", "passkey"],
  icon: "antd:safety-certificate",
  runtimeSignals: {
    emits: [
      // What the browser made, as the values of the registration Form (`{ values: { response } }`).
      { id: "credential", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formValues },
      // There is a passkey to save: the dialog's submit is greyed out until this.
      { id: "ready", action: "change", valueType: "boolean" },
      // The registration's answer passed on where it carries recovery codes, to the Widget that shows them.
      { id: "recoveryCodes", action: "activate", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult },
      // ...and the dialog they stand in opened.
      { id: "recovery", action: "activate", valueType: "none" },
    ],
    listens: [
      // The registration Form's answer.
      {
        id: "registered",
        channel: "submit",
        action: "activate",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult,
      },
    ],
  },
  fields: [],
  parseConfig: parsePhiAuthPasskeyEnrolmentWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiAuthPasskeyEnrolmentWidgetConfig>,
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
