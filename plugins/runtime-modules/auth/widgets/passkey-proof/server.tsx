import type { PhiBlockRuntime } from "../../../../../types";
import { PhiRuntimeRenderClientType } from "../../../../../constants/runtime-render-client-types";
import { PhiRuntimeModuleRenderClientHost } from "../../../../../components/runtime/runtime-module-render-client-manifest";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../../components/widgets/label-sets/runtime-options";
import { getPhiAuthProofLabels } from "../../proof/label-set";
import { getPhiSecurityPageLabels } from "../../trees/security-label-set";
import type { PhiAuthPasskeyProofWidgetConfig } from "./config";

export async function PhiAuthPasskeyProofWidget({
  runtime,
  config,
}: {
  runtime: Pick<PhiBlockRuntime, "site" | "locale">;
  config: PhiAuthPasskeyProofWidgetConfig;
}) {
  const options = buildPhiWidgetLabelTranslatorOptions(runtime);
  const [proof, security] = await Promise.all([getPhiAuthProofLabels(options), getPhiSecurityPageLabels(options)]);
  const labels = { ...security.tokenProof, proof };
  return (
    <PhiRuntimeModuleRenderClientHost
      type={PhiRuntimeRenderClientType.AuthPasskeyProof}
      componentProps={{ config, labels }}
    />
  );
}
