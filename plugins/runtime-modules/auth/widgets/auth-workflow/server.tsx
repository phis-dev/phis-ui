import type { PhiBlockRuntime } from "../../../../../types";
import { PhiRuntimeRenderClientType } from "../../../../../constants/runtime-render-client-types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { getPhiAuthWorkflowBodyLabels } from "../../../../../components/widgets/label-sets/auth-workflow";
import { readPhiAuthWorkflowPreload } from "../../controller/workflow-preload";
import { getPhiAuthProofLabels } from "../../proof/label-set";
import type { PhiSignalRouteSet } from "../../../../../types/signals";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../../components/widgets/label-sets/runtime-options";

/**
 * The second factor's server half: its words, and the step a sign-in already waits at.
 *
 * This Widget rendered straight to its Client, so there was nowhere to resolve a Label Set and the body
 * it draws said everything in hard-coded English. A sentence a visitor reads is resolved on the server
 * in this package, once per render, in the locale the page is in -- the same shape the account security
 * Widget beside it already had.
 *
 * A step pending in this request goes along, so the first render draws it: waiting for the Controller's
 * answer left the sign-in empty after a reload, and Safari kept the emptied slot hidden once it was filled.
 * Only a pending step; anything else is the Controller's to say.
 */
export type PhiAuthWorkflowWidgetProps = {
  runtime: Pick<PhiBlockRuntime, "site" | "locale" | "viewer">;
  signalRoutes?: PhiSignalRouteSet | null;
};

export async function PhiAuthWorkflowWidget({ runtime, signalRoutes }: PhiAuthWorkflowWidgetProps) {
  const options = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [labels, proofLabels, { workflow }] = await Promise.all([
    getPhiAuthWorkflowBodyLabels(options),
    getPhiAuthProofLabels(options),
    readPhiAuthWorkflowPreload(runtime),
  ]);
  const initialWorkflow = workflow && workflow.state !== "complete" ? workflow : null;

  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiRuntimeRenderClientType.AuthWorkflow}
      componentProps={{ signalRoutes, labels, proofLabels, initialWorkflow }}
    />
  );
}
