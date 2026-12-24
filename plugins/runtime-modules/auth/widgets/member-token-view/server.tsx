import type { PhiBlockRuntime } from "../../../../../types";
import { PhiRuntimeRenderClientType } from "../../../../../constants/runtime-render-client-types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../../components/widgets/label-sets/runtime-options";
import { getPhiSecurityPageLabels } from "../../trees/security-label-set";
import type { PhiAuthMemberTokenViewWidgetConfig } from "./config";

export async function PhiAuthMemberTokenViewWidget({
  runtime,
  config,
}: {
  runtime: Pick<PhiBlockRuntime, "site" | "locale">;
  config: PhiAuthMemberTokenViewWidgetConfig;
}) {
  const options = buildPhiWidgetLabelTranslatorOptions(runtime);
  const { tokenView: labels } = await getPhiSecurityPageLabels(options);
  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiRuntimeRenderClientType.AuthMemberTokenView}
      componentProps={{ config, labels }}
    />
  );
}
