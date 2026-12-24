import {
  PHI_MEMBER_TOKEN_DAYS_DEFAULT,
  PHI_MEMBER_TOKEN_DAYS_MAX,
  PHI_MEMBER_TOKEN_LABEL_MAX,
  PhiMemberTokenScope,
} from "@phis/contracts/member-token";

import type { PhiFormDescriptor } from "../../../types";
import { createPhiFormId } from "../../../types/form-id";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import type { PhiFormSiteAdapter } from "../../../components/forms/form-resolution";
import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import { phiFormLabel as label, phiFormRequired as required } from "../../../components/forms/form-descriptor-text";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";
import { PHI_AUTH_MEMBER_TOKEN_SCOPES } from "./member-tokens/scopes";

export const PHI_AUTH_MEMBER_TOKEN_CREATE_FORM_ID = createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/member-token-create");

/** The handler the Module registers for it (`form-providers.ts`). */
const HANDLER_KEY = "auth.member-token.create" as const;

/**
 * The periods offered, as the select holds them: text, which the Form relay turns into Core's whole number
 * (`gateway/site-form-route.ts`). Core takes any whole number of days up to `PHI_MEMBER_TOKEN_DAYS_MAX`. */
const DAYS = [30, PHI_MEMBER_TOKEN_DAYS_DEFAULT, 180, PHI_MEMBER_TOKEN_DAYS_MAX] as const;

/**
 * Making a member token. The values are Core's `PhiMemberTokenCreateInput` but for `days`: `scopeFlags` is
 * the bits checked, and `factor` -- the second factor given for this token alone -- is nobody's to type
 * here. The `auth-passkey-proof` Widget above the Form takes a code or a passkey and hands it over on the
 * Form's `valuesSet`. Core answers the token once, carried by `submitSuccess` to whatever shows it.
 */
export const PHI_AUTH_MEMBER_TOKEN_CREATE_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_MEMBER_TOKEN_CREATE_FORM_ID,
  labelSetKey: "@phis/ui/modules/auth/labels/member-token-create",
  fields: [
    {
      key: "label",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("name", "Name"),
      placeholder: label("namePlaceholder", "Build server"),
      autoComplete: "off",
      config: { maxLength: PHI_MEMBER_TOKEN_LABEL_MAX },
      validation: [
        ...required("nameRequired", "Give the token a name."),
        { providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.maxLength, config: { max: PHI_MEMBER_TOKEN_LABEL_MAX } },
      ],
    },
    {
      key: "scopeFlags",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.flags,
      label: label("scopes", "What the token may do"),
      description: label(
        "scopesHint",
        "The token never does more than you may. Whoever holds it and the Site's key acts as you until it ends.",
      ),
      options: PHI_AUTH_MEMBER_TOKEN_SCOPES.map((scope) => ({
        value: scope.bit,
        label: label(`scope.${scope.key}`, scope.key),
        description: label(`scope.${scope.key}.description`, ""),
      })),
      initialValue: PhiMemberTokenScope.Read,
    },
    {
      key: "days",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("days", "Valid for"),
      options: DAYS.map((days) => ({ value: String(days), label: label(`days.${days}`, `${days} days`) })),
      initialValue: String(PHI_MEMBER_TOKEN_DAYS_DEFAULT),
    },
    // No rule of its own: a message under a hidden field is read by nobody, and Core refuses an input without it.
    { key: "factor", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
  ],
  layout: { gap: { compact: "sm", medium: "base" } },
  // Core's refusals by their code, in the reader's words.
  errors: {
    invalid_token_input: label(
      "errors.invalidInput",
      "Give a name, at least one thing the token may do and a period, and confirm with your authenticator app or a passkey.",
    ),
    factor_refused: label("errors.factorRefused", "The code or passkey was not accepted."),
    second_factor_required: label("errors.secondFactorRequired", "Set up an authenticator app or a passkey first."),
    factor_too_new: label("errors.factorTooNew", "Sign in again with this factor first."),
    too_many_tokens: label("errors.tooMany", "You have the most tokens you may have. Revoke one first."),
    too_many_attempts: label("errors.tooManyAttempts", "Too many attempts. Try again in a minute."),
    staff_only: label("errors.staffOnly", "Access tokens are for staff of this Site."),
  },
};

const loadLabels = createPhiFormLabelSetLoader(
  () => import("./trees/security-label-set").then((module) => module.getPhiSecurityPageLabels),
  (labels) => {
    const form = labels.tokenForm;
    return {
      name: form.name,
      namePlaceholder: form.namePlaceholder,
      nameRequired: form.nameRequired,
      scopes: form.scopes,
      scopesHint: form.scopesHint,
      ...Object.fromEntries(PHI_AUTH_MEMBER_TOKEN_SCOPES.flatMap((scope) => [
        [`scope.${scope.key}`, form.scope[scope.key].label],
        [`scope.${scope.key}.description`, form.scope[scope.key].description],
      ])),
      days: form.days,
      ...Object.fromEntries(DAYS.map((days) => [`days.${days}`, form.daysOption.replace("%1", String(days))])),
      errors: form.errors,
      actions: { submitLabel: form.submit },
    };
  },
);

/** The scopes the Form offers are the ones the viewer's roles give today. */
const adaptScopes: PhiFormSiteAdapter = async ({ runtime }, { descriptor, labels }) => {
  const { readPhiAuthAllowedTokenScopes } = await import("./member-tokens/allowed-scopes");
  const allowed = await readPhiAuthAllowedTokenScopes(runtime.site.key);
  const fields = descriptor.fields.map((field) => field.key === "scopeFlags"
    ? { ...field, options: field.options?.filter((option) => (allowed & Number(option.value)) !== 0) }
    : field);
  return { descriptor: { ...descriptor, fields }, labels };
};

export const PHI_AUTH_MEMBER_TOKEN_CREATE_RUNTIME_MODULE_FORM = definePhiRuntimeModuleForm({
  ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
  areas: ["app"],
  formId: PHI_AUTH_MEMBER_TOKEN_CREATE_FORM_ID,
  version: 1,
  flags: 0,
  title: "Access token",
  description: "Make an access token that lets a program act as the signed-in member on this Site.",
  category: "forms",
  tags: ["account", "security", "token"],
  descriptor: PHI_AUTH_MEMBER_TOKEN_CREATE_FORM_DESCRIPTOR,
  submitHandlerKey: HANDLER_KEY,
  loadLabels,
  adaptForm: adaptScopes,
});
