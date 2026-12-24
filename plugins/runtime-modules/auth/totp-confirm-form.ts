import type { PhiFormDescriptor } from "../../../types";
import { createPhiFormId } from "../../../types/form-id";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import { phiFormLabel as label } from "../../../components/forms/form-descriptor-text";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";

export const PHI_AUTH_TOTP_CONFIRM_FORM_ID = createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/totp-confirm");

/** The length of the code an authenticator app shows, which is what Core checks (RFC 6238, six digits). */
const PHI_AUTH_TOTP_CODE_LENGTH = 6;

/**
 * Confirming an authenticator app the account is adding: the pending factor Core created and the code the
 * app shows for it.
 *
 * `factorId` is nobody's to type. The enrolment Widget beside the Form starts the enrolment and hands the
 * id over on its `enrolment` output, which the Page routes to this Form's `valuesSet`; the code is the
 * `otp` field. The answer is Core's: `{ recoveryCodes }` for a signed-in account, carried by the Form's
 * `submitSuccess` to whatever shows them -- the Security Page's recovery dialog.
 */
export const PHI_AUTH_TOTP_CONFIRM_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_TOTP_CONFIRM_FORM_ID,
  labelSetKey: "@phis/ui/modules/auth/labels/totp-confirm",
  fields: [
    { key: "factorId", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    {
      key: "code",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.otp,
      label: label("code", "Authenticator code"),
      // Asked once there is a factor to confirm: before that, the step is the proof above.
      visibleWhen: { source: "form", valuePath: "factorId", operator: "truthy" },
      config: { length: PHI_AUTH_TOTP_CODE_LENGTH, characters: "digits" },
      validation: [
        { providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required },
        { providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.exactLength, config: { length: PHI_AUTH_TOTP_CODE_LENGTH } },
      ],
    },
  ],
  layout: { gap: { compact: "sm", medium: "base" } },
};

/*
 * The words the second-factor body already had for the same thing, so nothing is translated twice: the
 * code's name and the refusal for a code that would not verify.
 */
const loadTotpConfirmLabels = createPhiFormLabelSetLoader(
  () => import("../../../components/widgets/label-sets/auth-workflow").then((module) => module.getPhiAuthWorkflowBodyLabels),
  (labels) => ({
    code: labels.enroll.codeAriaLabel,
    actions: { submitLabel: labels.verify },
  }),
);

/** App only, like the account's other credentials: an authenticator is added to an account somebody is signed in to. */
export const PHI_AUTH_TOTP_CONFIRM_RUNTIME_MODULE_FORM = definePhiRuntimeModuleForm({
  ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
  areas: ["app"],
  formId: PHI_AUTH_TOTP_CONFIRM_FORM_ID,
  version: 1,
  flags: 0,
  title: "Authenticator app confirmation",
  description: "Confirm an authenticator app being added to the signed-in account with the code it shows.",
  category: "forms",
  tags: ["account", "security", "totp"],
  descriptor: PHI_AUTH_TOTP_CONFIRM_FORM_DESCRIPTOR,
  submitHandlerKey: "auth.totp.confirm",
  loadLabels: loadTotpConfirmLabels,
});
