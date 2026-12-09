import type { PhiFormDescriptor } from "../../../types";
import { createPhiFormId } from "../../../types/form-id";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import { phiFormLabel as label } from "../../../components/forms/form-descriptor-text";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";

export const PHI_AUTH_RECOVERY_CODES_REGENERATE_FORM_ID = createPhiFormId(
  PHI_SHARED_PACKAGE_NAME,
  "auth/recovery-codes-regenerate",
);

/**
 * Asking Core for a new set of recovery codes. Nothing to type: the account is the session's, and the
 * question this Form answers is whether the person means it -- the dialog it stands in says that every
 * earlier code stops working, and its footer's button is the yes. Core answers `{ recoveryCodes }`, ten new
 * codes in position order, carried by the Form's `submitSuccess` to the Security Page's dialog that shows
 * them once. A person without a second factor, or one who asked too often, is told so in their words.
 */
export const PHI_AUTH_RECOVERY_CODES_REGENERATE_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_RECOVERY_CODES_REGENERATE_FORM_ID,
  labelSetKey: "@phis/ui/modules/auth/labels/recovery-codes-regenerate",
  fields: [],
  errors: {
    second_factor_required: label(
      "errors.secondFactorRequired",
      "Recovery codes need an authenticator app or a passkey. Add one first.",
    ),
    too_many_attempts: label("errors.tooManyAttempts", "Too many attempts. Try again in a minute."),
  },
};

const loadRecoveryCodesRegenerateLabels = createPhiFormLabelSetLoader(
  () => import("./trees/security-label-set").then((module) => module.getPhiSecurityPageLabels),
  (labels) => ({
    errors: {
      secondFactorRequired: labels.recoveryCodesTable.secondFactorRequired,
      tooManyAttempts: labels.recoveryCodesTable.tooManyAttempts,
    },
    actions: { submitLabel: labels.recoveryCodesTable.regenerate },
  }),
);

/** App only: the codes belong to an account somebody is signed in to. */
export const PHI_AUTH_RECOVERY_CODES_REGENERATE_RUNTIME_MODULE_FORM = definePhiRuntimeModuleForm({
  ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
  areas: ["app"],
  formId: PHI_AUTH_RECOVERY_CODES_REGENERATE_FORM_ID,
  version: 1,
  flags: 0,
  title: "Recovery codes renewal",
  description: "Replace the signed-in account's recovery codes with ten new ones; the earlier codes stop working.",
  category: "forms",
  tags: ["account", "security", "recovery-codes"],
  descriptor: PHI_AUTH_RECOVERY_CODES_REGENERATE_FORM_DESCRIPTOR,
  submitHandlerKey: "auth.recovery-codes.regenerate",
  loadLabels: loadRecoveryCodesRegenerateLabels,
});
