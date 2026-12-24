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
import { PHI_AUTH_PASSKEY_REGISTER_HANDLER_KEY } from "../../../helpers/auth-passkey-registration";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";

export const PHI_AUTH_PASSKEY_REGISTER_FORM_ID = createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/passkey-register");
export const PHI_AUTH_PASSKEY_RENAME_FORM_ID = createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/passkey-rename");

/** The longest name Core keeps for a passkey (`normalizePasskeyLabel`). */
const PHI_AUTH_PASSKEY_LABEL_MAX_LENGTH = 128;

const NAME_FIELD = {
  key: "label",
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
  label: label("name", "Name"),
  placeholder: label("namePlaceholder", "MacBook, iPhone, security key"),
  autoComplete: "off",
  config: { maxLength: PHI_AUTH_PASSKEY_LABEL_MAX_LENGTH },
  validation: [
    { providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required },
    { providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.maxLength, config: { max: PHI_AUTH_PASSKEY_LABEL_MAX_LENGTH } },
  ],
} as const;

/**
 * Registering a passkey the account is adding: what the browser made and the name to show for it.
 *
 * `response` is nobody's to type. The passkey enrolment Widget beside the Form asks Core for options, has
 * the browser create the passkey and hands its `RegistrationResponseJSON` over as JSON text on its
 * `credential` output, which the Page routes to this Form's `valuesSet`; the relay reads it back into the
 * object Core takes (`shapePhiAuthPasskeyRegistrationBody`). Core answers the passkey and, with the
 * account's first, `recoveryCodes`, carried by the Form's `submitSuccess` to whatever shows them.
 */
export const PHI_AUTH_PASSKEY_REGISTER_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_PASSKEY_REGISTER_FORM_ID,
  labelSetKey: "@phis/ui/modules/auth/labels/passkey-register",
  fields: [
    {
      key: "response",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden,
      // Nothing to submit until the browser made the passkey.
      validation: [{ providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required }],
    },
    // Asked once there is a passkey to name: before that, the step is the proof above.
    { ...NAME_FIELD, visibleWhen: { source: "form", valuePath: "response", operator: "truthy" } },
  ],
  layout: { gap: { compact: "sm", medium: "base" } },
};

/** Renaming one of the account's passkeys: its id, which the handler's path takes, and the new name. */
export const PHI_AUTH_PASSKEY_RENAME_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_PASSKEY_RENAME_FORM_ID,
  labelSetKey: "@phis/ui/modules/auth/labels/passkey-rename",
  fields: [
    { key: "id", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    NAME_FIELD,
  ],
  layout: { gap: { compact: "sm", medium: "base" } },
};

// The Security Page's words for a passkey's name, the same in both Forms.
const loadPasskeyFormLabels = createPhiFormLabelSetLoader(
  () => import("./trees/security-label-set").then((module) => module.getPhiSecurityPageLabels),
  (labels) => ({
    name: labels.passkeyForm.name,
    namePlaceholder: labels.passkeyForm.namePlaceholder,
    actions: { submitLabel: labels.passkeyForm.save },
  }),
);

/** App only, like the account's other credentials: a passkey belongs to an account somebody is signed in to. */
export const PHI_AUTH_PASSKEY_RUNTIME_MODULE_FORMS = [
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    areas: ["app"],
    formId: PHI_AUTH_PASSKEY_REGISTER_FORM_ID,
    version: 1,
    flags: 0,
    title: "Passkey registration",
    description: "Save a passkey the browser just created for the signed-in account, under a name.",
    category: "forms",
    tags: ["account", "security", "passkey"],
    descriptor: PHI_AUTH_PASSKEY_REGISTER_FORM_DESCRIPTOR,
    submitHandlerKey: PHI_AUTH_PASSKEY_REGISTER_HANDLER_KEY,
    loadLabels: loadPasskeyFormLabels,
  }),
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    areas: ["app"],
    formId: PHI_AUTH_PASSKEY_RENAME_FORM_ID,
    version: 1,
    flags: 0,
    title: "Passkey name",
    description: "Rename one of the signed-in account's passkeys.",
    category: "forms",
    tags: ["account", "security", "passkey"],
    descriptor: PHI_AUTH_PASSKEY_RENAME_FORM_DESCRIPTOR,
    submitHandlerKey: "auth.passkey.rename",
    loadLabels: loadPasskeyFormLabels,
  }),
] as const;
