import type { PhiCmsServerWidgetPlugin } from "../../../types";
import type { PhiGlobalTranslatorOptions } from "../../../gateway/tr";
import type { PhiCredentialsPageLabels } from "./labels";
import type { PhiSecretInstanceActionsWidgetConfig } from "../../widgets/config/secret-instance-actions";
import { PhiSecretInstanceActionsWidget } from "./widget-server";

/** The Widget as a server plugin of one Module: its definition, the type its Render Client is under, its words. */
export function createPhiSecretInstanceActionsWidgetPlugin(
  definition: Omit<PhiCmsServerWidgetPlugin<PhiSecretInstanceActionsWidgetConfig>, "render">,
  type: string,
  readLabels: (options: PhiGlobalTranslatorOptions) => Promise<PhiCredentialsPageLabels>,
): PhiCmsServerWidgetPlugin<PhiSecretInstanceActionsWidgetConfig> {
  return {
    ...definition,
    render: ({ config, runtime }) => (
      <PhiSecretInstanceActionsWidget config={config} runtime={runtime} type={type} readLabels={readLabels} />
    ),
  };
}
