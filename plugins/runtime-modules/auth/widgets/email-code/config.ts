import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { readPhiConfigSignalRoutes } from "../../../../../components/widgets/config/signal-routes-config";

/**
 * The email code as the account's settings have it: off, on, or on and resting, and turned on or off in place.
 *
 * Turning it on is the proof Core asks first (`proof/step.tsx`), the code sent to the account's address typed
 * in, and, where the account had none to use, the recovery codes; turning it off asks once. It reads
 * `GET account/security`; `reload` reads it again after another factor came or went, and `changed` says that
 * this one did.
 */
export type PhiAuthEmailCodeWidgetConfig = {
  signalRoutes: ReturnType<typeof readPhiConfigSignalRoutes>;
};

function parsePhiAuthEmailCodeWidgetConfig(
  rawConfig: Record<string, unknown> | null | undefined,
): PhiAuthEmailCodeWidgetConfig {
  return { signalRoutes: readPhiConfigSignalRoutes(rawConfig ?? {}) };
}

export const PHI_AUTH_EMAIL_CODE_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("auth-email-code"),
  typeKey: "auth-email-code",
  slotSizePolicy: "fill-inline",
  title: "Email Code",
  description: "The signed-in account's email code as a second factor: turned on with a code sent to its address, or off.",
  category: "account",
  tags: ["auth", "security", "email"],
  icon: "antd:mail",
  runtimeSignals: {
    emits: [
      // The email code was turned on or off; the Page routes this to what depends on the factors.
      { id: "changed", action: "activate", valueType: "none" },
    ],
    listens: [
      // Read the account again -- another factor was added or removed.
      { id: "reload", channel: "reload", action: "activate", valueType: "none" },
    ],
  },
  fields: [],
  defaultConfig: { signalRoutes: null },
  parseConfig: parsePhiAuthEmailCodeWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiAuthEmailCodeWidgetConfig>,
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
