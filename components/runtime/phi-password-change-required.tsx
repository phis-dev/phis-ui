import { findPhiFormDefinitionByPurpose, PHI_FORM_PURPOSES } from "../forms/form-registry";
import { getPhiPasswordChangeRequiredLabels } from "../widgets/label-sets/profile";
import { PhiFormWidget } from "../forms/phi-form-widget";
import { parsePhiFormWidgetConfig } from "../forms/form-widget-config";
import { createPhiRuntimeFormControllerRequirement } from "../forms/runtime-form-controller-requirement";
import type { PhiResolvedRuntimeRenderRegistry } from "../../plugins/runtime-modules/contracts";
import type { PhiBlockRuntime } from "../../types";
import { createPhiCoreRuntimeControllerAddress } from "./core-runtime-controller-address";
import { PhiPasswordChangeRequiredModal } from "./phi-password-change-required-modal";
import { PhiPlatformRuntimeControllerClientHost } from "./platform-runtime-controller-client-host";
import { buildPhiWidgetLabelTranslatorOptions } from "../widgets/label-sets/runtime-options";

// Names the dialog's Form and the Form Controller that answers it.
const FORM_INSTANCE_KEY = "password-change-required";

/*
 * The Form's success asks for the Page again: the account no longer carries the flag then, and the Page
 * renders without this in front of it.
 */
const RELOAD_ON_SUCCESS = {
  emits: [{
    routeKey: "password-change-required-reload",
    capabilityId: "submitSuccess",
    scope: "site",
    channel: "reload",
    action: "activate",
    valueType: "none",
    receiver: createPhiCoreRuntimeControllerAddress(),
  }],
};

/**
 * What a Page shows in front of itself while an administrator's password change is outstanding.
 *
 * The Form is whichever an active Module registers for `account-password-change` -- the Auth Module's
 * own, or the one a replacement brings -- and not a Form id Core would have to know. Where no Module
 * supplies one, the reset link that went out with the administrator's request is the way on, and
 * signing out is offered rather than a link to somewhere that has no Form either.
 *
 * The Form stands in no tree, so no Widget requirement brings its Form Controller: it is mounted here,
 * at `page` scope. Without it nothing answers the Form's submit.
 */
export async function PhiPasswordChangeRequired({
  runtime,
  registry,
}: {
  runtime: PhiBlockRuntime;
  registry: PhiResolvedRuntimeRenderRegistry;
}) {
  const labels = await getPhiPasswordChangeRequiredLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  const form = findPhiFormDefinitionByPurpose(
    registry.formDefinitionsById.values(),
    PHI_FORM_PURPOSES.accountPasswordChange,
  );

  return (
    <>
      {form ? (
        <PhiPlatformRuntimeControllerClientHost
          controllers={[{
            setting: { ...createPhiRuntimeFormControllerRequirement(FORM_INSTANCE_KEY), mountScope: "page" },
            runtime,
          }]}
        />
      ) : null}
      <PhiPasswordChangeRequiredModal
        title={labels.title}
        text={form ? labels.text : labels.emailOnlyText}
        signOutLabel={form ? null : labels.signOut}
      >
        {form ? (
          <PhiFormWidget
            runtime={runtime}
            registry={registry}
            formId={form.formId}
            formInstanceKey={FORM_INSTANCE_KEY}
            /*
             * The button belongs to the Form here: the dialog has no action of its own while a Form stands
             * in it. Enter is stated because this dialog is no Modal Overlay, which would answer it.
             */
            config={parsePhiFormWidgetConfig({
              formId: form.formId,
              submit: "inline",
              submitOnEnter: true,
              signalRoutes: RELOAD_ON_SUCCESS,
            })}
          />
        ) : null}
      </PhiPasswordChangeRequiredModal>
    </>
  );
}
