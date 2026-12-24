import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";
import type { PhiFormDescriptor, PhiFormFieldDescriptor } from "../../../types";
import { createPhiFormId, type PhiFormId } from "../../../types/form-id";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import { flattenPhiFormLabels } from "../../../components/forms/form-labels";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { phiFormLabel as label } from "../../../components/forms/form-descriptor-text";
import { PHI_FORM_DEFAULT_LAYOUT, PHI_FORM_ROW_FULL } from "../../../components/forms/form-descriptor-contract";
import { PHI_LAYOUT } from "../../../theme/phi-tokens";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../components/widgets/label-sets/runtime-options";

export const PHI_AUTH_ADMIN_SETTINGS_FORM_IDS = {
  policy: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/admin-policy"),
  passwordMethod: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/admin-password-method"),
  passkeyMethod: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/admin-passkey-method"),
  factorPolicy: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/admin-factor-policy"),
  sessionPolicy: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/admin-session-policy"),
  installationCreate: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/admin-installation-create"),
  installationEdit: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "auth/admin-installation-edit"),
} as const;

const PHI_AUTH_ADMIN_SETTINGS_FORM_HANDLER_KEYS = {
  policy: "auth.admin.policy",
  passwordMethod: "auth.admin.password-method",
  passkeyMethod: "auth.admin.passkey-method",
  factorPolicy: "auth.admin.factor-policy",
  sessionPolicy: "auth.admin.session-policy",
  installationCreate: "auth.admin.installation-create",
  installationUpdate: "auth.admin.installation-update",
} as const;

const LABEL_SET_KEY = "@phis/ui/modules/auth/labels/admin-settings" as const;

const FORM_LAYOUT = {
  columns: { compact: 1, medium: 1, wide: 1 },
  gap: { compact: "sm", medium: "base" },
  labelPlacement: "side",
  labelAlign: "start",
} as const;

const POLICY_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.policy,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    {
      key: "registrationMode",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("registrationMode", "Registration"),
      options: [
        { value: "disabled", label: label("registrationModeDisabled", "Disabled") },
        { value: "invite-only", label: label("registrationModeInviteOnly", "Invite only") },
        { value: "automatic", label: label("registrationModeAutomatic", "Automatic") },
      ],
      initialValue: "disabled",
    },
    {
      key: "existingAccountLinking",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("linking", "Existing account linking"),
      options: [
        { value: "verified-email-confirm", label: label("linkingConfirm", "Verified email plus explicit confirmation") },
        { value: "verified-email-auto", label: label("linkingAuto", "Automatic for trusted verified email") },
        { value: "disabled", label: label("linkingDisabled", "Disabled") },
      ],
      initialValue: "verified-email-confirm",
    },
    {
      key: "allowPrivilegedAutoLink",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.switch,
      label: label("privilegedAutoLink", "Allow automatic linking for privileged memberships"),
      initialValue: false,
    },
  ],
  layout: FORM_LAYOUT,
};

const PASSWORD_METHOD_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.passwordMethod,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    {
      key: "enabled",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.switch,
      label: label("methodEnabled", "Enabled"),
      initialValue: false,
    },
    {
      key: "sortOrder",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.number,
      label: label("methodSortOrder", "Sort order"),
      initialValue: 0,
      config: { precision: 0 },
    },
    {
      key: "minLength",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.number,
      label: label("passwordMinLength", "Minimum password length"),
      description: label("passwordMinLengthHint", "10 to 64 characters. Applies to passwords set from now on."),
      initialValue: 10,
      config: { precision: 0, min: 10, max: 64 },
      validation: [{
        providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required,
        message: label("passwordMinLengthRequired", "Enter a minimum password length."),
      }],
    },
  ],
  layout: FORM_LAYOUT,
};

/*
 * Passkeys, as Core's section takes them: two switches, sign-in without a password and the answer to the
 * second-factor challenge. People may register passkeys in their profile while either is on.
 */
const PASSKEY_METHOD_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.passkeyMethod,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    {
      key: "signIn",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.switch,
      label: label("passkeySignIn", "Sign in with a passkey"),
      description: label("passkeySignInHint", "Offers passwordless sign-in on the login page and in the browser's address suggestions."),
      initialValue: false,
    },
    {
      key: "secondFactor",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.switch,
      label: label("passkeySecondFactor", "Passkey as second factor"),
      description: label("passkeySecondFactorHint", "Lets a passkey answer the second-factor step after a password or provider sign-in."),
      initialValue: false,
    },
  ],
  layout: FORM_LAYOUT,
};

const FACTOR_LEVEL_OPTIONS = [
  { value: "optional", label: label("factorLevelOptional", "The member decides") },
  { value: "second-factor", label: label("factorLevelSecondFactor", "Required: email code is enough") },
  { value: "strong-second-factor", label: label("factorLevelStrong", "Required: app or passkey") },
];

/** The level of one audience, and, while it asks for something, the day it starts to. */
function factorAudienceFields(
  audience: "staff" | "customers",
  requirement: { label: PhiFormFieldDescriptor["label"]; description?: PhiFormFieldDescriptor["description"] },
  graceUntilLabel: PhiFormFieldDescriptor["label"],
): PhiFormFieldDescriptor[] {
  return [
    {
      key: `${audience}Requirement`,
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      ...requirement,
      options: FACTOR_LEVEL_OPTIONS,
      initialValue: "optional",
      // The levels are sentences, longer than a fitted select's 233: it starts at 377, or fills a narrower row.
      sizing: { mode: "content", minWidth: PHI_LAYOUT.contentMaxNarrow },
    },
    {
      key: `${audience}GraceUntil`,
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.date,
      label: graceUntilLabel,
      description: label("factorGraceUntilHint", "Without a date, the requirement applies from the next sign-in. With a date, it applies from the start of that day (site time zone) to every sign-in and session, and an earlier requirement stays until then. Today means right away."),
      visibleWhen: {
        match: "any",
        conditions: (["second-factor", "strong-second-factor"] as const).map((value) => ({
          source: "form" as const,
          valuePath: `${audience}Requirement`,
          operator: "equals" as const,
          value,
        })),
      },
    },
  ];
}

const FACTOR_POLICY_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.factorPolicy,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    ...factorAudienceFields(
      "staff",
      {
        label: label("factorStaff", "Staff"),
        description: label("factorAudienceHint", "Staff are accounts with a role on this site, customers all others."),
      },
      label("factorStaffGraceUntil", "Staff: required from"),
    ),
    ...factorAudienceFields(
      "customers",
      { label: label("factorCustomers", "Customers") },
      label("factorCustomersGraceUntil", "Customers: required from"),
    ),
    {
      key: "emailCode",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.switch,
      label: label("emailCode", "Email code"),
      description: label("emailCodeHint", "Lets members confirm a sign-in with a code sent to their email address. Whoever can read the mailbox can also reset the password, so it protects less than an app or a passkey."),
      initialValue: true,
    },
    {
      key: "recoveryCodes",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.switch,
      label: label("recoveryCodes", "Recovery codes"),
      description: label("recoveryCodesHint", "One-time codes that stand in for a lost second factor. Off issues and accepts none."),
      initialValue: true,
    },
  ],
  /*
   * Labels above their fields up to 610: beside them, a column under 377 cuts a level off. From there the
   * labels stand beside their fields, as everywhere.
   */
  layout: {
    ...FORM_LAYOUT,
    label: { compact: PHI_FORM_ROW_FULL.compact, medium: PHI_FORM_ROW_FULL.medium, wide: PHI_FORM_DEFAULT_LAYOUT.label.wide },
    control: { compact: PHI_FORM_ROW_FULL.compact, medium: PHI_FORM_ROW_FULL.medium, wide: PHI_FORM_DEFAULT_LAYOUT.control.wide },
  },
};

const SESSION_POLICY_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.sessionPolicy,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    {
      key: "lifetimeDays",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.number,
      label: label("sessionLifetime", "Session lifetime in days"),
      description: label("sessionLifetimeHint", "How long a sign-in lasts, 1 to 90 days. Applies to sign-ins from now on."),
      initialValue: 14,
      config: { precision: 0, min: 1, max: 90 },
      validation: [{
        providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required,
        message: label("sessionLifetimeRequired", "Enter a session lifetime."),
      }],
    },
  ],
  layout: FORM_LAYOUT,
};

const PROVIDER_OPTIONS = [
  { value: "google", label: label("providerGoogle", "Google") },
  { value: "apple", label: label("providerApple", "Apple") },
  { value: "github", label: label("providerGithub", "GitHub") },
  { value: "microsoft", label: label("providerMicrosoft", "Microsoft") },
] as const;

/*
 * Which settings a provider has, as the Form shows them: a field the chosen provider does not read is
 * not drawn. The provider is the create Form's own select and a hidden field of the edit Form, filled
 * from the row. The server refuses a setting a provider has no use for either way
 * (`buildAuthInstallationConfig`); this only keeps the Form from offering it.
 */
function forProviders(...providerKeys: readonly string[]): NonNullable<PhiFormFieldDescriptor["visibleWhen"]> {
  return {
    match: "any",
    conditions: providerKeys.map((value) => ({
      source: "form" as const,
      valuePath: "providerKey",
      operator: "equals" as const,
      value,
    })),
  };
}

const INSTALLATION_SHARED_FIELDS = [
  {
    key: "clientId",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
    label: label("installationClientId", "Client ID"),
    autoComplete: "off",
    validation: [{
      providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required,
      message: label("installationClientIdRequired", "Client ID is required."),
    }],
  },
  {
    key: "clientSecret",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.password,
    label: label("installationClientSecret", "Client secret"),
    description: label(
      "installationClientSecretHint",
      "Leave empty to keep the currently stored secret. For Apple, the contents of the .p8 key file.",
    ),
    autoComplete: "new-password",
  },
  {
    key: "tenant",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
    label: label("installationTenant", "Tenant"),
    description: label("installationTenantHint", "Microsoft only: common, organizations, consumers, or a tenant UUID."),
    placeholder: label("installationTenantPlaceholder", "common"),
    autoComplete: "off",
    visibleWhen: forProviders("microsoft"),
  },
  /*
   * Apple issues a signing key instead of a client secret; the client secret is signed from the key,
   * the developer team and the key's id for every token request.
   */
  {
    key: "teamId",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
    label: label("installationTeamId", "Team ID"),
    description: label("installationTeamIdHint", "The ten characters shown at the top right of the Apple Developer account."),
    autoComplete: "off",
    visibleWhen: forProviders("apple"),
  },
  {
    key: "keyId",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
    label: label("installationKeyId", "Key ID"),
    description: label("installationKeyIdHint", "The ten characters of the Sign in with Apple key under Keys."),
    autoComplete: "off",
    visibleWhen: forProviders("apple"),
  },
  /*
   * The provider's own settings, in one field each.
   *
   * Every one of these is read on every login -- the scope the authorize URL asks for, the restriction
   * the callback checks, the prompt it passes on, the trust that decides whether a verified address may
   * join an existing account. Until this form carried them there was no way to set them short of
   * editing the Site's Auth JSON by hand, which meant the restriction in particular was a door that
   * looked closed and was open.
   *
   * Lists as words in a text field, not as a tag editor: a scope and an organization login are typed
   * from a provider's documentation, and the server reads spaces and commas alike. A field that does
   * not apply to the chosen provider is refused by the server rather than quietly stored, so the hint
   * names who it is for.
   */
  {
    key: "scopes",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
    label: label("installationScopes", "Scopes"),
    description: label("installationScopesHint", "Space separated. Empty asks the provider for the login defaults."),
    autoComplete: "off",
  },
  {
    key: "restrictions",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
    label: label("installationRestrictions", "Restrict sign-in to"),
    description: label(
      "installationRestrictionsHint",
      "Space separated, and empty admits everyone the provider admits. GitHub organizations for GitHub, hosted domains for Google.",
    ),
    autoComplete: "off",
    visibleWhen: forProviders("google", "github"),
  },
  {
    key: "prompt",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
    label: label("installationPrompt", "Prompt"),
    description: label("installationPromptHint", "OpenID providers only: login, consent, or select_account."),
    autoComplete: "off",
    visibleWhen: forProviders("google", "microsoft"),
  },
  {
    key: "callbackOrigin",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.url,
    label: label("installationCallbackOrigin", "Callback origin"),
    description: label("installationCallbackOriginHint", "Optional origin from the allowedCallbackOrigins policy. Empty uses the site's public base URL."),
    autoComplete: "off",
  },
  {
    key: "trustedEmailLink",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.switch,
    label: label("installationTrustedEmailLink", "Trust for email linking"),
    description: label(
      "installationTrustedEmailLinkHint",
      "Lets a verified address from this provider join an existing account without a further proof, where the site policy allows it.",
    ),
    initialValue: false,
  },
  {
    key: "enabled",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.switch,
    label: label("installationEnabled", "Installation enabled"),
    description: label(
      "installationEnabledHint",
      "The connection to the provider: its credentials may be used at all. Off keeps them stored and refuses every use, on login and elsewhere.",
    ),
    initialValue: true,
  },
] as const;

const INSTALLATION_CREATE_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.installationCreate,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    {
      key: "installationKey",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("installationKey", "Installation key"),
      description: label("installationKeyHint", "Stable lowercase slug, unique per site (for example google-workspace)."),
      autoComplete: "off",
      validation: [
        {
          providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required,
          message: label("installationKeyRequired", "Installation key is required."),
        },
        {
          providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.pattern,
          message: label("installationKeyInvalid", "Use a lowercase slug of letters, digits, and dashes."),
          config: { source: "^[a-z0-9][a-z0-9-]{0,63}$" },
        },
      ],
    },
    {
      key: "providerKey",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("installationProvider", "Provider"),
      options: PROVIDER_OPTIONS,
      initialValue: "google",
    },
    ...INSTALLATION_SHARED_FIELDS,
  ],
  layout: FORM_LAYOUT,
};

const INSTALLATION_EDIT_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.installationEdit,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    { key: "installationKey", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    // Read by the fields' conditions only; an installation keeps its provider.
    { key: "providerKey", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    // Read by the client secret's placeholder only: "configured" or "missing", never the secret.
    { key: "secretStatus", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    // The secret itself never reaches the browser, only whether one is stored (`secretStatus`, above):
    // an empty field says so. The create form has no such field and no stored secret.
    ...INSTALLATION_SHARED_FIELDS.map((field): PhiFormFieldDescriptor => field.key === "clientSecret"
      ? {
        ...field,
        placeholderWhen: {
          when: { source: "form", valuePath: "secretStatus", operator: "equals", value: "configured" },
          text: label("installationClientSecretStored", "•••••••• stored"),
        },
      }
      : field),
    {
      key: "loginEnabled",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.switch,
      label: label("installationLoginEnabled", "Offer on login"),
      description: label(
        "installationLoginEnabledHint",
        "One use of the connection: a button on the login page. Signing in through the provider needs both switches on.",
      ),
      initialValue: false,
    },
    {
      key: "sortOrder",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.number,
      label: label("installationSortOrder", "Sort order"),
      initialValue: 10,
      config: { precision: 0 },
    },
  ],
  layout: FORM_LAYOUT,
};

async function loadLabels(
  context: Parameters<NonNullable<ReturnType<typeof definePhiRuntimeModuleForm>["loadLabels"]>>[0],
) {
  const { getPhiAuthAdminSettingsLabels } = await import("../../../components/forms/auth-admin-settings-labels");
  const labels = await getPhiAuthAdminSettingsLabels(buildPhiWidgetLabelTranslatorOptions(context.runtime));
  return flattenPhiFormLabels({
    actions: { submitLabel: labels.submitLabel },
    registrationMode: labels.policy.registrationMode,
    registrationModeDisabled: labels.policy.registrationModeDisabled,
    registrationModeInviteOnly: labels.policy.registrationModeInviteOnly,
    registrationModeAutomatic: labels.policy.registrationModeAutomatic,
    linking: labels.policy.linking,
    linkingConfirm: labels.policy.linkingConfirm,
    linkingAuto: labels.policy.linkingAuto,
    linkingDisabled: labels.policy.linkingDisabled,
    privilegedAutoLink: labels.policy.privilegedAutoLink,
    methodEnabled: labels.method.enabled,
    methodSortOrder: labels.method.sortOrder,
    passkeySignIn: labels.passkey.signIn,
    passkeySignInHint: labels.passkey.signInHint,
    passkeySecondFactor: labels.passkey.secondFactor,
    passkeySecondFactorHint: labels.passkey.secondFactorHint,
    factorLevelOptional: labels.factor.levelOptional,
    factorLevelSecondFactor: labels.factor.levelSecondFactor,
    factorLevelStrong: labels.factor.levelStrong,
    factorStaff: labels.factor.staff,
    factorStaffGraceUntil: labels.factor.staffGraceUntil,
    factorCustomers: labels.factor.customers,
    factorCustomersGraceUntil: labels.factor.customersGraceUntil,
    factorAudienceHint: labels.factor.audienceHint,
    factorGraceUntilHint: labels.factor.graceUntilHint,
    emailCode: labels.factor.emailCode,
    emailCodeHint: labels.factor.emailCodeHint,
    recoveryCodes: labels.factor.recoveryCodes,
    recoveryCodesHint: labels.factor.recoveryCodesHint,
    passwordMinLength: labels.method.minLength,
    passwordMinLengthHint: labels.method.minLengthHint,
    passwordMinLengthRequired: labels.method.minLengthRequired,
    sessionLifetime: labels.session.lifetime,
    sessionLifetimeHint: labels.session.lifetimeHint,
    sessionLifetimeRequired: labels.session.lifetimeRequired,
    providerGoogle: "Google",
    providerApple: "Apple",
    providerGithub: "GitHub",
    providerMicrosoft: "Microsoft",
    installationKey: labels.installations.installationKey,
    installationKeyRequired: labels.installations.installationKeyRequired,
    installationKeyHint: labels.installations.installationKeyHint,
    installationKeyInvalid: labels.installations.installationKeyInvalid,
    installationProvider: labels.installations.provider,
    installationClientId: labels.providers.clientId,
    installationClientIdRequired: labels.providers.clientIdRequired,
    installationClientSecret: labels.providers.clientSecret,
    installationClientSecretHint: labels.providers.secretHint,
    installationClientSecretStored: labels.providers.secretStoredPlaceholder,
    installationTenant: labels.providers.tenant,
    installationTenantHint: labels.installations.tenantHint,
    installationTenantPlaceholder: labels.providers.tenantPlaceholder,
    installationTeamId: labels.providers.teamId,
    installationTeamIdHint: labels.providers.teamIdHint,
    installationKeyId: labels.providers.keyId,
    installationKeyIdHint: labels.providers.keyIdHint,
    installationScopes: labels.providers.scopes,
    installationScopesHint: labels.providers.scopesHint,
    installationRestrictions: labels.providers.restrictions,
    installationRestrictionsHint: labels.providers.restrictionsHint,
    installationPrompt: labels.providers.prompt,
    installationPromptHint: labels.providers.promptHint,
    installationTrustedEmailLink: labels.providers.trustedEmailLink,
    installationTrustedEmailLinkHint: labels.providers.trustedEmailLinkHint,
    installationCallbackOrigin: labels.installations.callbackOrigin,
    installationCallbackOriginHint: labels.installations.callbackOriginHint,
    installationEnabled: labels.providers.enabled,
    installationLoginEnabled: labels.providers.loginEnabled,
    installationEnabledHint: labels.providers.enabledHint,
    installationLoginEnabledHint: labels.providers.loginEnabledHint,
    installationSortOrder: labels.providers.sortOrder,
  });
}

function defineAuthAdminSettingsForm(input: {
  formId: PhiFormId;
  handlerKey: string;
  title: string;
  description: string;
  descriptor: PhiFormDescriptor;
}) {
  return definePhiRuntimeModuleForm({
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    areas: ["admin"],
    formId: input.formId,
    version: 1,
    flags: 0,
    title: input.title,
    description: input.description,
    category: "forms",
    tags: ["settings", "auth", "admin"],
    descriptor: input.descriptor,
    submitHandlerKey: input.handlerKey,
    loadLabels,
  });
}

export const PHI_AUTH_ADMIN_SETTINGS_RUNTIME_MODULE_FORMS = [
  defineAuthAdminSettingsForm({
    formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.policy,
    handlerKey: PHI_AUTH_ADMIN_SETTINGS_FORM_HANDLER_KEYS.policy,
    title: "Auth registration and linking policy",
    description: "Registration mode and existing-account linking for the current site.",
    descriptor: POLICY_FORM_DESCRIPTOR,
  }),
  defineAuthAdminSettingsForm({
    formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.passwordMethod,
    handlerKey: PHI_AUTH_ADMIN_SETTINGS_FORM_HANDLER_KEYS.passwordMethod,
    title: "Password login method",
    description: "Enablement and order of the built-in password login method.",
    descriptor: PASSWORD_METHOD_FORM_DESCRIPTOR,
  }),
  defineAuthAdminSettingsForm({
    formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.passkeyMethod,
    handlerKey: PHI_AUTH_ADMIN_SETTINGS_FORM_HANDLER_KEYS.passkeyMethod,
    title: "Passkey method",
    description: "Passwordless sign-in with a passkey and passkeys as a second factor.",
    descriptor: PASSKEY_METHOD_FORM_DESCRIPTOR,
  }),
  defineAuthAdminSettingsForm({
    formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.factorPolicy,
    handlerKey: PHI_AUTH_ADMIN_SETTINGS_FORM_HANDLER_KEYS.factorPolicy,
    title: "Second-factor policy",
    description: "Second-factor requirement, whom it asks (staff, customers) and its transition period.",
    descriptor: FACTOR_POLICY_FORM_DESCRIPTOR,
  }),
  defineAuthAdminSettingsForm({
    formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.sessionPolicy,
    handlerKey: PHI_AUTH_ADMIN_SETTINGS_FORM_HANDLER_KEYS.sessionPolicy,
    title: "Session policy",
    description: "How long a sign-in lasts.",
    descriptor: SESSION_POLICY_FORM_DESCRIPTOR,
  }),
  defineAuthAdminSettingsForm({
    formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.installationCreate,
    handlerKey: PHI_AUTH_ADMIN_SETTINGS_FORM_HANDLER_KEYS.installationCreate,
    title: "Add provider installation",
    description: "Create an identity provider installation for the current site.",
    descriptor: INSTALLATION_CREATE_FORM_DESCRIPTOR,
  }),
  defineAuthAdminSettingsForm({
    formId: PHI_AUTH_ADMIN_SETTINGS_FORM_IDS.installationEdit,
    handlerKey: PHI_AUTH_ADMIN_SETTINGS_FORM_HANDLER_KEYS.installationUpdate,
    title: "Edit provider installation",
    description: "Update one identity provider installation of the current site.",
    descriptor: INSTALLATION_EDIT_FORM_DESCRIPTOR,
  }),
] as const;
