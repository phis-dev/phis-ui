import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiMessageLabel, definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../../gateway/label-set";
import { PHI_AUTH_RUNTIME_MODULE_IDENTITY } from "../ids";

const PHI_SECURITY_PAGE_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_AUTH_RUNTIME_MODULE_IDENTITY, {
  key: "preset:security-page",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    page: "Security",
    password: "Password",
    email: "Email",
    authenticators: "Authenticator app",
    authenticators_description: definePhiMessageLabel(
      "Manage the authenticator apps that confirm your sign-in on this site.",
    ),
    // Moved here from the security Widget's set with their wording, so their translations still apply.
    providers: "Linked login providers",
    providers_description: definePhiMessageLabel(
      "External accounts you can sign in with, such as Google or GitHub, linked to this account.",
    ),
    providers_empty: definePhiMessageLabel("No external login provider linked."),
    providers_footer: definePhiMessageLabel("%1 linked"),
    providers_column_provider: "Provider",
    providers_column_issuer: "Issuer",
    providers_column_linked: "Linked",
    providers_column_last_used: "Last used",
    sessions: "Sessions",
    sessions_description: definePhiMessageLabel(
      "Devices and browsers signed in to your account; end one you don't recognise.",
    ),
    sessions_table: "Sessions",
    sessions_column_device: "Device",
    sessions_column_ip: "IP address",
    sessions_column_signed_in: "Signed in",
    sessions_column_last_active: "Last active",
    sessions_column_current: "This device",
    sessions_this_device: "This device",
    sessions_empty: definePhiMessageLabel("No other session is signed in."),
    sessions_footer: definePhiMessageLabel("%1 signed in"),
    sessions_end: "End session",
    sessions_end_title: definePhiMessageLabel("End this session?"),
    sessions_end_description: definePhiMessageLabel("The device is signed out and has to sign in again."),
    sessions_cancel: "Cancel",
  },
});

export async function getPhiSecurityPageLabels(options: PhiGlobalTranslatorOptions) {
  const labels = await getPhiLabelSet(options, PHI_SECURITY_PAGE_LABEL_SET);
  return {
    page: labels.page,
    password: labels.password,
    email: labels.email,
    authenticators: labels.authenticators,
    authenticatorsDescription: labels.authenticators_description,
    providers: labels.providers,
    providersDescription: labels.providers_description,
    providersTable: {
      empty: labels.providers_empty,
      footer: labels.providers_footer,
      columns: {
        provider: labels.providers_column_provider,
        issuer: labels.providers_column_issuer,
        linked: labels.providers_column_linked,
        lastUsed: labels.providers_column_last_used,
      },
    },
    sessions: labels.sessions,
    sessionsDescription: labels.sessions_description,
    sessionsTable: {
      label: labels.sessions_table,
      columns: {
        device: labels.sessions_column_device,
        ip: labels.sessions_column_ip,
        signedIn: labels.sessions_column_signed_in,
        lastActive: labels.sessions_column_last_active,
        current: labels.sessions_column_current,
      },
      thisDevice: labels.sessions_this_device,
      empty: labels.sessions_empty,
      footer: labels.sessions_footer,
      end: labels.sessions_end,
      endTitle: labels.sessions_end_title,
      endDescription: labels.sessions_end_description,
      cancel: labels.sessions_cancel,
    },
  };
}
