import type { PhiBlockRuntime } from "../../../../../types";
import { PhiRuntimeRenderClientType } from "../../../../../constants/runtime-render-client-types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { getPhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-sets/auth-workflow";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../../components/widgets/label-sets/runtime-options";
import type { PhiAuthTotpEnrolmentWidgetConfig } from "./config";

/**
 * The enrolment's words are the second-factor body's (`widget:auth-workflow`): the same sentences the
 * sign-in step says about the same QR code and the same recovery codes, translated once.
 */
export async function PhiAuthTotpEnrolmentWidget({
  runtime,
  config,
}: {
  runtime: Pick<PhiBlockRuntime, "site" | "locale">;
  config: PhiAuthTotpEnrolmentWidgetConfig;
}) {
  const labels = await getPhiAuthWorkflowBodyLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiRuntimeRenderClientType.AuthTotpEnrolment}
      componentProps={{
        config,
        labels: {
          intro: labels.enroll.intro,
          recoveryDescription: labels.recovery.description,
          setupFailed: labels.errors.setupFailed,
        },
      }}
    />
  );
}
