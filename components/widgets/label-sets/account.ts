import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../gateway/tr";
import { definePhiLabelSet, definePhiMessageLabel, getPhiLabelSet } from "../../../gateway/label-set";
import { PHI_CMS_AREAS, PHI_CMS_SPECIAL_AREA_KEYS, type PhiCmsAreaKey } from "../../../constants/cms-areas";

/*
 * The Areas the menu names, every one but Public, in the registry's words: `area_<key>`. A new Area of the
 * registry is named here without anybody adding it.
 */
const PHI_ACCOUNT_MENU_AREA_LABELS = Object.fromEntries(
  PHI_CMS_AREAS.filter((area) => area.key !== "public").map((area) => [`area_${area.key}`, area.label]),
) as Record<`area_${Exclude<PhiCmsAreaKey, "public">}`, string>;

const PHI_ACCOUNT_MENU_LABEL_SET = definePhiLabelSet({
  key: "widget:account-menu",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    account: "Account",
    /*
     * The action, not the column head: "Login" in this register is a table's, so the button and the
     * dialog it opens name their own.
     */
    login: { text: "Login", ctx: "Web UI label, action" },
    register: "Register",
    // The Areas, named here because the menu is where a person reads them rather than routes by them.
    areas_title: "Go to",
    ...PHI_ACCOUNT_MENU_AREA_LABELS,
  },
});

const PHI_LOGIN_MODAL_LABEL_SET = definePhiLabelSet({
  key: "widget:login-modal",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    title: { text: "Login", ctx: "Web UI label, action" },
    submit_label: "Sign in",
    email_label: "Email",
    password_label: "Password",
    forgot_password_label: "Forgot password",
    register_label: "Create account",
    email_required: definePhiMessageLabel("Please enter your email."),
    email_invalid: definePhiMessageLabel("Please enter a valid email address."),
    password_required: definePhiMessageLabel("Please enter your password."),
    error_init_session: definePhiMessageLabel("Could not initialize login session."),
    error_account_disabled: definePhiMessageLabel("Your account is disabled. Please contact support."),
    error_invalid_credentials: definePhiMessageLabel("Invalid credentials."),
    error_login_failed: definePhiMessageLabel("Login failed."),
    error_network: definePhiMessageLabel("Network error while logging in."),
    methods_separator: "Or continue with",
    provider_link_title: "Confirm your existing account",
    provider_link_text: definePhiMessageLabel("An account with this email address already exists. Enter its password to link it with this sign-in method and sign in."),
    provider_link_password_label: "Password",
    provider_link_password_required: definePhiMessageLabel("Enter your existing account password."),
    provider_link_submit_label: "Link account and sign in",
    error_method_failed: definePhiMessageLabel("Authentication could not be started."),
    error_method_unavailable: definePhiMessageLabel("Could not initialize the sign-in session."),
    methods_passkey: "Sign in with a passkey",
    error_passkey_disabled: definePhiMessageLabel("Passkey sign-in is not available on this site."),
    error_too_many_attempts: definePhiMessageLabel("Too many attempts. Wait a minute and try again."),
    // The passkey's own refusals, worded as the second-factor step words them.
    passkey_error_unsupported: definePhiMessageLabel("This browser cannot use passkeys."),
    passkey_error_address: definePhiMessageLabel("Passkeys can't be used on this address. Open the site at its main address and try again."),
    passkey_error_cancelled: definePhiMessageLabel("The passkey prompt was closed. Try again."),
    passkey_error_exists: definePhiMessageLabel("This device already holds a passkey for this account."),
    passkey_error_unknown: definePhiMessageLabel("This passkey is not registered for this account."),
    passkey_error_other_address: definePhiMessageLabel("This passkey was registered for another address of this site."),
    passkey_error_expired: definePhiMessageLabel("The request expired. Try again."),
    passkey_error_failed: definePhiMessageLabel("The passkey could not be used."),
  },
});

export async function getPhiAccountMenuLabels(options: PhiGlobalTranslatorOptions) {
  const labels = await getPhiLabelSet(options, PHI_ACCOUNT_MENU_LABEL_SET);
  return {
    trigger: {
      account: labels.account,
    },
    guest: {
      login: labels.login,
      register: labels.register,
    },
    /*
     * Public is absent on purpose, and so is its name: the menu does not offer it, so a translated
     * label for it would be a string nothing renders. See `buildPhiAccountAreaEntries`.
     */
    areas: {
      title: labels.areas_title,
      ...Object.fromEntries(PHI_CMS_SPECIAL_AREA_KEYS.map((area) => [area, labels[`area_${area}`]])) as
        Record<Exclude<PhiCmsAreaKey, "public">, string>,
    },
  };
}

export async function getPhiLoginFormLabels(options: PhiGlobalTranslatorOptions) {
  const labels = await getPhiLabelSet(options, PHI_LOGIN_MODAL_LABEL_SET);
  return {
    title: labels.title,
    actions: {
      submitLabel: labels.submit_label,
      forgotPasswordLabel: labels.forgot_password_label,
      registerLabel: labels.register_label,
    },
    fields: {
      email: {
        label: labels.email_label,
        required: labels.email_required,
        invalid: labels.email_invalid,
      },
      password: {
        label: labels.password_label,
        required: labels.password_required,
      },
    },
    errors: {
      accountDisabled: labels.error_account_disabled,
      initSession: labels.error_init_session,
      invalidCredentials: labels.error_invalid_credentials,
      loginFailed: labels.error_login_failed,
      network: labels.error_network,
    },
  };
}

/**
 * The second form on the Login page, for the visitor an external provider has just identified.
 *
 * It is its own form because it asks its own question -- one password, for an account that already
 * exists -- and it is reached only by coming back from a provider with `?auth=link_required`.
 */
export async function getPhiProviderLinkConfirmationFormLabels(options: PhiGlobalTranslatorOptions) {
  const labels = await getPhiLabelSet(options, PHI_LOGIN_MODAL_LABEL_SET);
  return {
    providerLink: {
      passwordLabel: labels.provider_link_password_label,
      passwordRequired: labels.provider_link_password_required,
      text: labels.provider_link_text,
    },
    actions: {
      submitLabel: labels.provider_link_submit_label,
    },
  };
}

/** What the row of external providers says, which is not the form's business and not its label set. */
export async function getPhiAuthMethodsLabels(options: PhiGlobalTranslatorOptions) {
  const labels = await getPhiLabelSet(options, PHI_LOGIN_MODAL_LABEL_SET);
  return {
    separator: labels.methods_separator,
    failed: labels.error_method_failed,
    unavailable: labels.error_method_unavailable,
    passkey: {
      signIn: labels.methods_passkey,
      disabled: labels.error_passkey_disabled,
      tooManyAttempts: labels.error_too_many_attempts,
      accountDisabled: labels.error_account_disabled,
      errors: {
        unsupported: labels.passkey_error_unsupported,
        address: labels.passkey_error_address,
        cancelled: labels.passkey_error_cancelled,
        exists: labels.passkey_error_exists,
        unknown: labels.passkey_error_unknown,
        otherAddress: labels.passkey_error_other_address,
        expired: labels.passkey_error_expired,
        failed: labels.passkey_error_failed,
      },
    },
  };
}
