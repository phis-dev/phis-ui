import "server-only";

import { PhiRuntimeModuleRenderClientHost } from "../../../../../runtime-render-client";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../../components/widgets/label-sets/runtime-options";
import type { PhiBlockRuntime } from "../../../../../types";
import { getPhiAdminWellKnownLabels } from "../../trees/admin-well-known-label-set";
import { PHI_WELL_KNOWN_ACTIONS_WIDGET_TYPE, type PhiWellKnownActionsWidgetConfig } from "./config";

export async function PhiWellKnownActionsWidget({
  config,
  runtime,
}: {
  config?: PhiWellKnownActionsWidgetConfig;
  runtime: PhiBlockRuntime;
}) {
  const labels = await getPhiAdminWellKnownLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  return (
    <PhiRuntimeModuleRenderClientHost
      type={PHI_WELL_KNOWN_ACTIONS_WIDGET_TYPE}
      componentProps={{ config, labels }}
    />
  );
}
