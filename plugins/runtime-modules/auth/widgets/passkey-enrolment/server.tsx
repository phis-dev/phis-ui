import type { PhiBlockRuntime } from "../../../../../types";
import { PhiRuntimeRenderClientType } from "../../../../../constants/runtime-render-client-types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { getPhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-sets/auth-workflow";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../../components/widgets/label-sets/runtime-options";
import type { PhiAuthPasskeyEnrolmentWidgetConfig } from "./config";

/**
 * The enrolment's words are the second-factor body's (`widget:auth-workflow`): the same sentences the
 * sign-in step says when a passkey is set up there, translated once.
 */
export async function PhiAuthPasskeyEnrolmentWidget({
  runtime,
  config,
}: {
  runtime: Pick<PhiBlockRuntime, "site" | "locale">;
  config: PhiAuthPasskeyEnrolmentWidgetConfig;
}) {
  const labels = await getPhiAuthWorkflowBodyLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiRuntimeRenderClientType.AuthPasskeyEnrolment}
      componentProps={{
        config,
        labels: {
          waiting: labels.passkey.waiting,
          created: labels.passkey.created,
          retry: labels.passkey.retry,
          errors: labels.passkey.errors,
        },
      }}
    />
  );
}
