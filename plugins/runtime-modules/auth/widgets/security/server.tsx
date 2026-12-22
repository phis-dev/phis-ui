import type { PhiBlockRuntime } from "../../../../../types";
import { PhiRuntimeRenderClientType } from "../../../../../constants/runtime-render-client-types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { getPhiAuthSecurityWidgetLabels } from "../../../../../components/widgets/label-sets/security";
import type { PhiAuthSecurityWidgetConfig } from "./config";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../../components/widgets/label-sets/runtime-options";

export type PhiAuthSecurityWidgetProps = {
  runtime: Pick<PhiBlockRuntime, "site" | "locale" | "viewer">;
  config?: PhiAuthSecurityWidgetConfig;
};

export async function PhiAuthSecurityWidget({ runtime, config }: PhiAuthSecurityWidgetProps) {
  const labels = await getPhiAuthSecurityWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime));

  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiRuntimeRenderClientType.AuthSecurity}
      componentProps={{ runtime, config, labels, apiPath: "/api/auth/account/security" }}
    />
  );
}
