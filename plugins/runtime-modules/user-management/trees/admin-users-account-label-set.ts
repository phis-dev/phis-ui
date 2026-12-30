import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiCountLabel, definePhiMessageLabel, definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../../gateway/label-set";
import { PHI_USER_MANAGEMENT_RUNTIME_MODULE_IDENTITY } from "../ids";

/*
 * The words of the Users page about a member's account beyond the membership: their access tokens and
 * their linked sign-in providers. The refusals are Core's codes said for a reader; they travel to the
 * Table Provider in `params.words`, which answers in the browser where no Label Set is read.
 */
const PHI_ADMIN_USERS_ACCOUNT_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_USER_MANAGEMENT_RUNTIME_MODULE_IDENTITY, {
  key: "preset:admin-users-page-account",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    tokens_action: "Access tokens",
    tokens_title: "Access tokens",
    tokens_description: definePhiMessageLabel("Tokens with which members let a program act on this Site with their own rights. Revoking one stops it at once."),
    tokens_empty: definePhiMessageLabel("No access tokens."),
    tokens_footer: definePhiCountLabel({ one: "%1 token", other: "%1 tokens" }),
    column_person: "Person",
    column_email: "Email",
    column_label: "Label",
    column_scopes: "Scopes",
    column_created: "Created",
    column_expires: "Expires",
    column_last_used: "Last used",
    column_operator: "Issued by operator",
    scope_read: "Read",
    scope_content: "Content",
    scope_structure: "Structure",
    scope_publish: "Publish",
    scope_members: "Members",
    scope_settings: "Settings",
    scope_commands: "Add-on commands",
    scope_media: "Media",
    revoke_label: "Revoke",
    revoke_title: definePhiMessageLabel("Revoke this token?"),
    revoke_text: definePhiMessageLabel("Whatever uses it stops working at once. This cannot be undone."),
    revoke_ok: "Revoke",
    token_not_found: definePhiMessageLabel("This token no longer exists."),
    identities_action: "Sign-in providers",
    identities_self: definePhiMessageLabel("Your own sign-in providers are unlinked in your account."),
    identities_title: "Sign-in providers",
    identities_description: definePhiMessageLabel("The sign-in providers linked to this person's account."),
    identities_empty: definePhiMessageLabel("No linked sign-in providers."),
    identities_footer: definePhiCountLabel({ one: "%1 sign-in provider", other: "%1 sign-in providers" }),
    column_provider: "Provider",
    column_linked: "Linked",
    unlink_label: "Unlink",
    unlink_title: definePhiMessageLabel("Unlink this sign-in provider?"),
    unlink_text: definePhiMessageLabel("Sessions that signed in with it end, and the person receives an email. This does not block the provider: they can link it again at a later sign-in."),
    unlink_ok: "Unlink",
    account_shared: definePhiMessageLabel("This account belongs to other sites as well; only the member can unlink."),
    last_sign_in_method: definePhiMessageLabel("Without it the person could no longer sign in. They need a password or a passkey first."),
    identity_not_found: definePhiMessageLabel("This linked sign-in no longer exists."),
    cancel: "Cancel",
  },
});

export async function getPhiAdminUsersAccountLabels(options: PhiGlobalTranslatorOptions) {
  return getPhiLabelSet(options, PHI_ADMIN_USERS_ACCOUNT_LABEL_SET);
}
