import "server-only";

import { PhiRuntimeModuleRenderClientHost } from "../../../../../runtime-render-client";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../../components/widgets/label-sets/runtime-options";
import type { PhiBlockRuntime } from "../../../../../types";
import { getPhiAdminCredentialsPageLabels } from "../../trees/admin-credentials-label-set";
import {
  PHI_SECRET_INSTANCE_ACTIONS_WIDGET_TYPE,
  type PhiSecretInstanceActionsWidgetConfig,
} from "./config";

/** Handed to the Render Client by type, with its words read here in the page's language. */
export async function PhiSecretInstanceActionsWidget({
  config,
  runtime,
}: {
  config?: PhiSecretInstanceActionsWidgetConfig;
  runtime: PhiBlockRuntime;
}) {
  const { widget: labels } = await getPhiAdminCredentialsPageLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  return (
    <PhiRuntimeModuleRenderClientHost
      type={PHI_SECRET_INSTANCE_ACTIONS_WIDGET_TYPE}
      componentProps={{ config, labels }}
    />
  );
}
