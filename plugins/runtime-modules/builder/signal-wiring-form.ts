import type { PhiFormDescriptor } from "../../../types/form-descriptor";
import { phiFormFlowHalfColumns } from "../../../components/forms/form-descriptor-contract";
import { createPhiFormId } from "../../../types/form-id";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import { PHI_BUILDER_RUNTIME_MODULE_ID } from "../../../plugins/runtime-modules/builder/ids";
import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import type { PhiFormLabelSetLoader } from "../../../components/forms/form-resolution";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../components/widgets/label-sets/runtime-options";
import { phiFormLabel as label } from "../../../components/forms/form-descriptor-text";

export const PHI_BUILDER_SIGNAL_WIRING_FORM_ID = createPhiFormId(PHI_SHARED_PACKAGE_NAME, "builder/signal-wiring");
const PHI_BUILDER_SIGNAL_WIRING_FORM_LABEL_SET_KEY = "@phis/ui/modules/builder/labels/signal-wiring" as const;


/**
 * The Signal wiring Form.
 *
 * Four selects, each backed by an options provider rather than a static list, because what may be
 * chosen depends on what was chosen before it: a sender endpoint offers its own outputs, and only
 * receivers that can take that output are offered at all. The providers read the wiring session from the
 * Builder workspace store, which the Builder controller keeps in step with this Form as it is edited.
 *
 * Per the Form contract the descriptor carries no actions and no presentation -- Apply and Cancel are
 * the overlay's footer, and the overlay decides that it is a Modal.
 */
const descriptor: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_BUILDER_SIGNAL_WIRING_FORM_ID,
  labelSetKey: PHI_BUILDER_SIGNAL_WIRING_FORM_LABEL_SET_KEY,
  layout: { gap: { compact: "sm", medium: "base" } },
  fields: phiFormFlowHalfColumns([
    {
      key: "senderAddress",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("fields.senderAddress.label", "Sender endpoint"),
      validation: [{ providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required, message: label("fields.senderAddress.required", "Pick the endpoint that emits.") }],
      optionsProvider: { providerKey: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalSenders },
    },
    {
      key: "senderCapabilityId",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("fields.senderCapabilityId.label", "Sender output"),
      validation: [{ providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required, message: label("fields.senderCapabilityId.required", "Pick the output to route.") }],
      optionsProvider: { providerKey: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalSenderCapabilities },
      disabledWhen: { source: "form", valuePath: "senderAddress", operator: "falsy" },
    },
    {
      key: "receiverAddress",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("fields.receiverAddress.label", "Receiver endpoint"),
      validation: [{ providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required, message: label("fields.receiverAddress.required", "Pick the endpoint that receives.") }],
      optionsProvider: { providerKey: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalReceivers },
      disabledWhen: { source: "form", valuePath: "senderCapabilityId", operator: "falsy" },
    },
    {
      key: "receiverCapabilityId",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("fields.receiverCapabilityId.label", "Receiver input"),
      validation: [{ providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required, message: label("fields.receiverCapabilityId.required", "Pick the input to route into.") }],
      optionsProvider: { providerKey: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalReceiverCapabilities },
      disabledWhen: { source: "form", valuePath: "receiverAddress", operator: "falsy" },
    },
    /*
     * The fifth select is a name, because the thing it names is not on the page yet.
     *
     * An input that takes a Form field needs to be told which one, and the field keys of a Form are its
     * descriptor's, which no options provider here can read. So it is typed, and the wiring refuses to
     * apply a `form-field` route without it -- the same refusal an unfinished cascade gets. It stays
     * empty for every other input, where a field name would be read by nobody.
     */
    {
      key: "fieldKey",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("fields.fieldKey.label", "Form field"),
      description: label("fields.fieldKey.description", "Only for an input that writes a Form field."),
      disabledWhen: { source: "form", valuePath: "receiverCapabilityId", operator: "falsy" },
    },
  ]),
};

/*
 * The four field labels come from the Signals label set, which already carried this vocabulary from the
 * Modal that predated the overlay contract -- `senderEndpoint`, `senderOutput`, `receiverEndpoint`,
 * `receiverInput` outlived the surface that used them. The required messages and the Form field's two
 * texts stand there beside them.
 */
const loadPhiBuilderSignalWiringFormLabels: PhiFormLabelSetLoader = async ({ runtime }) => {
  const { getPhiSignalsWidgetLabels } = await import("../../../components/widgets/label-sets/signals");
  const labels = await getPhiSignalsWidgetLabels(buildPhiWidgetLabelTranslatorOptions(runtime));
  return {
    "fields.senderAddress.label": labels.routes.senderEndpoint,
    "fields.senderCapabilityId.label": labels.routes.senderOutput,
    "fields.receiverAddress.label": labels.routes.receiverEndpoint,
    "fields.receiverCapabilityId.label": labels.routes.receiverInput,
    "fields.senderAddress.required": labels.routes.senderEndpointRequired,
    "fields.senderCapabilityId.required": labels.routes.senderOutputRequired,
    "fields.receiverAddress.required": labels.routes.receiverEndpointRequired,
    "fields.receiverCapabilityId.required": labels.routes.receiverInputRequired,
    "fields.fieldKey.label": labels.routes.formField,
    "fields.fieldKey.description": labels.routes.formFieldDescription,
  };
};

export const PHI_BUILDER_SIGNAL_WIRING_FORM = definePhiRuntimeModuleForm({
  ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
  areas: ["builder"],
  formId: PHI_BUILDER_SIGNAL_WIRING_FORM_ID,
  version: 1,
  flags: 0,
  title: "Builder signal wiring",
  description: "Route one Signal from the selected block to a receiver in the same Area.",
  category: "forms",
  tags: ["builder", "signals"],
  descriptor,
  loadLabels: loadPhiBuilderSignalWiringFormLabels,
  submitHandlerKey: null,
});
