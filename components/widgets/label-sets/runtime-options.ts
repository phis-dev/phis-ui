import type { PhiBlockRuntime } from "../../../types";
import type { PhiDashboardCardContext } from "../../../types/dashboard-cards";
import type { PhiGlobalTranslatorOptions } from "../../../gateway/tr";
import { readPhiServerApiCredentials } from "../../../helpers/phis-server-credentials";

export function buildPhiWidgetLabelTranslatorOptions(
  runtime: Pick<PhiBlockRuntime, "locale">,
): PhiGlobalTranslatorOptions {
  return {
    apiBaseUrl: readPhiServerApiCredentials().apiBaseUrl,
    internalToken: readPhiServerApiCredentials().internalToken,
    locale: runtime.locale.current,
  };
}

/** The same for a dashboard card, whose context carries the connection and the language itself. */
export function buildPhiCardLabelTranslatorOptions(
  context: Pick<PhiDashboardCardContext, "apiBaseUrl" | "internalToken" | "locale">,
): PhiGlobalTranslatorOptions {
  return {
    apiBaseUrl: context.apiBaseUrl,
    internalToken: context.internalToken,
    locale: context.locale,
  };
}
