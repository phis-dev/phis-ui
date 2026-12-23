import {
  PHI_AUTH_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_HANDLER_PROVIDER_KEYS,
} from "../../../components/forms/form-provider-contract";
import type { PhiFormFieldTypeProviderDescriptor } from "../../../types/form-descriptor";
import { PHI_AUTH_RUNTIME_MODULE_ID } from "./ids";

export const PHI_AUTH_FORM_FIELD_TYPE_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_AUTH_FORM_FIELD_PROVIDER_KEYS.termsConsent,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    title: "Terms consent",
    valueType: "boolean",
    presentation: "control",
    settingsFields: [
      { key: "text", type: "string", label: "Consent sentence, with %1 where the link goes" },
      { key: "linkLabel", type: "string", label: "Link label" },
      { key: "href", type: "url", label: "Link URL", required: true },
    ],
  },
  {
    key: PHI_AUTH_FORM_FIELD_PROVIDER_KEYS.resetProof,
    ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID,
    title: "Password reset passkey proof",
    valueType: "string",
    presentation: "control",
    settingsFields: [],
  },
] as const satisfies readonly PhiFormFieldTypeProviderDescriptor[];

export const PHI_AUTH_FORM_HANDLER_PROVIDER_DESCRIPTORS = [
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authAdminInstallationCreate, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Auth Admin installation create", phase: "submit", handlerKey: "auth.admin.installation-create", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/auth/admin/installations", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authAdminInstallationUpdate, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Auth Admin installation update", phase: "submit", handlerKey: "auth.admin.installation-update", category: "auth", transport: "relay", method: "PATCH", endpointKey: null, upstreamPath: "/api/v1/auth/admin/installations", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authAdminPolicy, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Auth Admin policy", phase: "submit", handlerKey: "auth.admin.policy", category: "auth", transport: "relay", method: "PATCH", endpointKey: null, upstreamPath: "/api/v1/auth/admin/policy", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authAdminPasswordMethod, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Auth Admin password method", phase: "submit", handlerKey: "auth.admin.password-method", category: "auth", transport: "relay", method: "PATCH", endpointKey: null, upstreamPath: "/api/v1/auth/admin/password-method", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authAdminFactorPolicy, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Auth Admin second-factor policy", phase: "submit", handlerKey: "auth.admin.factor-policy", category: "auth", transport: "relay", method: "PATCH", endpointKey: null, upstreamPath: "/api/v1/auth/admin/factor-policy", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authAdminSessionPolicy, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Auth Admin session policy", phase: "submit", handlerKey: "auth.admin.session-policy", category: "auth", transport: "relay", method: "PATCH", endpointKey: null, upstreamPath: "/api/v1/auth/admin/session-policy", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  // Core's two switches for passkeys, `{ signIn, secondFactor }`, exactly as the Form holds them.
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authAdminPasskeyMethod, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Auth Admin passkey method", phase: "submit", handlerKey: "auth.admin.passkey-method", category: "auth", transport: "relay", method: "PATCH", endpointKey: null, upstreamPath: "/api/v1/auth/admin/passkey-method", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authLogin, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Login", phase: "submit", handlerKey: "auth.login", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/auth/password/login", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "none" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authRegistration, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Registration", phase: "submit", handlerKey: "auth.registration", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/forms/register", csrfPath: null, requiresCsrf: false, credentialPolicy: "none" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authRegistrationConfirm, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Registration Confirm", phase: "confirm", handlerKey: "auth.registration.confirm", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/forms/register/confirm", csrfPath: null, requiresCsrf: false, credentialPolicy: "none" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authConfirm, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Confirm", phase: "submit", handlerKey: "auth.confirm", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/forms/register/confirm", csrfPath: null, requiresCsrf: false, credentialPolicy: "none" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authConfirmPreview, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Confirm Preview", phase: "preview", handlerKey: "auth.confirm.preview", category: "auth", transport: "relay", method: "GET", endpointKey: null, upstreamPath: "/api/v1/forms/register/confirm-preview", csrfPath: null, requiresCsrf: false, credentialPolicy: "none" },
  // Both reset steps verify the CSRF token now, like every other write under `/api/v1/auth`. The second one
  // carries the session, which proves a passkey account where it signed in with a provider or passkey.
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authResetPassword, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Reset Password", phase: "submit", handlerKey: "auth.reset-password", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/auth/password/reset/request", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "none" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authResetPasswordConfirm, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Reset Password Confirm", phase: "confirm", handlerKey: "auth.reset-password.confirm", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/auth/password/reset/confirm", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authProviderLinkConfirm, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Provider Link Confirm", phase: "confirm", handlerKey: "auth.provider-link.confirm", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/auth/providers/link/confirm", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "auth-link" },
  /*
   * The two account credentials, reached with the session and nothing else.
   *
   * `site-session` is what makes them the asking person's own: the relay forwards the Site session
   * cookie, so the server answers about whoever is asking and no account id is ever sent. The email
   * one posts to `/request` because that is all a submit does -- the address moves when the link in
   * the mail is followed, through the registration confirm handler that already exists.
   */
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authProfilePassword, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Account password", phase: "submit", handlerKey: "auth.profile.password", category: "auth", transport: "relay", method: "PATCH", endpointKey: null, upstreamPath: "/api/v1/auth/profile/password", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authProfileEmail, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Account email", phase: "submit", handlerKey: "auth.profile.email", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/auth/profile/email/request", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  /*
   * Confirming an authenticator app the account is adding, with the code it shows. Core's workflow route:
   * it reads the session (an unfinished sign-in included), so the relay forwards it, and it answers the
   * account's recovery codes, which the Security Page's recovery dialog shows from the Form's result.
   */
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authTotpConfirm, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Authenticator app confirmation", phase: "submit", handlerKey: "auth.totp.confirm", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/auth/workflow/totp/confirm", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  /*
   * A passkey the account is adding: the browser's credential (JSON text in the Form, an object again in
   * the relay, `shapePhiAuthPasskeyRegistrationBody`) and its name. Core answers the passkey and, with the
   * account's first one, its recovery codes, which the Security Page shows from the Form's result.
   */
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authPasskeyRegister, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Passkey registration", phase: "submit", handlerKey: "auth.passkey.register", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/auth/account/passkeys/register/verify", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  // Renaming one of the account's passkeys; its id is the hidden field the path takes.
  /*
   * A new set of recovery codes for the account, every earlier code void. No body; Core answers the ten new
   * codes in position order, which the Security Page shows once from the Form's result.
   */
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authRecoveryCodesRegenerate, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Recovery codes renewal", phase: "submit", handlerKey: "auth.recovery-codes.regenerate", category: "auth", transport: "relay", method: "POST", endpointKey: null, upstreamPath: "/api/v1/auth/account/recovery-codes/regenerate", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
  { key: PHI_FORM_HANDLER_PROVIDER_KEYS.authPasskeyRename, ownerModuleId: PHI_AUTH_RUNTIME_MODULE_ID, title: "Passkey name", phase: "submit", handlerKey: "auth.passkey.rename", category: "auth", transport: "relay", method: "PATCH", endpointKey: null, upstreamPath: "/api/v1/auth/account/passkeys/{id}", csrfPath: "/api/v1/auth/csrf", requiresCsrf: true, credentialPolicy: "site-session" },
] as const;
