import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../../types/signals";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

/**
 * The sign-in methods that are not a password, as the Site has them configured.
 *
 * An external provider is a round trip to somebody else's login page and back, and a passkey is the
 * browser's own prompt -- or its suggestion in the email field, while the page waits (Conditional UI) --
 * so none of it is a form: there is nothing to fill in and nothing to submit. It stands beside the
 * password form as its own Widget, and a Site with neither configured simply does not place anything.
 *
 * Its routes: a passkey sign-in reports its result (`submitSuccess`, the Form result's shape) where the
 * password Form reports its own, to the Auth Controller; and the password Form's `submitting` reaches
 * `busy` here, which gives up the waiting passkey suggestion while the password goes in.
 */
export type PhiCmsAuthMethodsWidgetConfig = {
  signalRoutes: ReturnType<typeof readPhiConfigSignalRoutes>;
};

function parsePhiAuthMethodsWidgetConfig(
  rawConfig: Record<string, unknown> | null | undefined,
): PhiCmsAuthMethodsWidgetConfig {
  return { signalRoutes: readPhiConfigSignalRoutes(rawConfig ?? {}) };
}

export const PHI_AUTH_METHODS_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("auth-methods"),
  typeKey: "auth-methods",
  title: "Sign-in Methods",
  description: "Passkey sign-in and the external identity providers this Site is configured to accept.",
  category: "account",
  tags: ["auth", "login", "oauth", "passkey"],
  icon: "antd:login",
  slotSizePolicy: "fill-inline",
  runtimeSignals: {
    emits: [
      // A passkey sign-in's answer, as the login Form reports its own.
      { id: "submitSuccess", action: "activate", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.formResult },
    ],
    listens: [
      // The password Form is submitting: the passkey waiting in the email field's suggestions is given up.
      { id: "busy", channel: "busy", action: "change", valueType: "boolean" },
    ],
  },
  fields: [],
  defaultConfig: {},
  parseConfig: parsePhiAuthMethodsWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiCmsAuthMethodsWidgetConfig>,
  | "kind"
  | "pluginKey"
  | "typeKey"
  | "title"
  | "description"
  | "category"
  | "tags"
  | "icon"
  | "slotSizePolicy"
  | "runtimeSignals"
  | "fields"
  | "defaultConfig"
  | "parseConfig"
>;
