import "server-only";

import { PhiRuntimeModuleRenderClientHost } from "../../../runtime-render-client";
import { buildPhiWidgetLabelTranslatorOptions } from "../../widgets/label-sets/runtime-options";
import type { PhiBlockRuntime } from "../../../types";
import type { PhiCredentialsPageLabels } from "./labels";
import type { PhiGlobalTranslatorOptions } from "../../../gateway/tr";
import type { PhiSecretInstanceActionsWidgetConfig } from "../../widgets/config/secret-instance-actions";

/** Handed to the Render Client by type, with its words read here in the page's language. */
export async function PhiSecretInstanceActionsWidget({
  config,
  runtime,
  type,
  readLabels,
}: {
  config?: PhiSecretInstanceActionsWidgetConfig;
  runtime: PhiBlockRuntime;
  /** The Widget type the Render Client is registered under: the Admin's or the Internal Area's. */
  type: string;
  /** The owning Module's label reader (`definePhiCredentialsPageLabels`). */
  readLabels: (options: PhiGlobalTranslatorOptions) => Promise<PhiCredentialsPageLabels>;
}) {
  const { widget: labels } = await readLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  return (
    <PhiRuntimeModuleRenderClientHost
      type={type}
      componentProps={{ config, labels }}
    />
  );
}
