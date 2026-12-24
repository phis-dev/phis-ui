import type { PhiBlockRuntime } from "../../../../../types";
import { PhiRuntimeRenderClientType } from "../../../../../constants/runtime-render-client-types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { getPhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-sets/auth-workflow";
import { getPhiAuthSecurityWidgetLabels } from "../../../../../components/widgets/label-sets/security";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../../components/widgets/label-sets/runtime-options";
import { getPhiAuthProofLabels } from "../../proof/label-set";
import { getPhiSecurityPageLabels } from "../../trees/security-label-set";
import type { PhiAuthEmailCodeWidgetConfig } from "./config";

/** Its words are those of the sign-in step, the proof step and the account security panels, translated once. */
export async function PhiAuthEmailCodeWidget({
  runtime,
  config,
}: {
  runtime: Pick<PhiBlockRuntime, "site" | "locale" | "viewer">;
  config: PhiAuthEmailCodeWidgetConfig;
}) {
  const options = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [workflow, proof, page, security] = await Promise.all([
    getPhiAuthWorkflowBodyLabels(options),
    getPhiAuthProofLabels(options),
    getPhiSecurityPageLabels(options),
    getPhiAuthSecurityWidgetLabels(options),
  ]);
  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiRuntimeRenderClientType.AuthEmailCode}
      componentProps={{
        config,
        address: runtime.viewer.userEmail?.trim() || null,
        locale: runtime.locale.current,
        labels: {
          ...page.emailCodePanel,
          loadFailed: security.errors.loadFailed,
          lastRequiredFactor: security.errors.lastRequiredFactor,
          cancel: security.confirmCancel,
          workflow,
          proof,
        },
      }}
    />
  );
}
