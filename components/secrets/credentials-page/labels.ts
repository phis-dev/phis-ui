import "server-only";

import { PHI_TR_CTX_WEB_UI_MESSAGE, PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../gateway/tr";
import { definePhiCountLabel, definePhiRuntimeModuleLabelSet, definePhiMessageLabel, getPhiLabelSet } from "../../../gateway/label-set";
import {
  PHI_SECRET_INSTANCE_DEFAULT_LABELS,
  type PhiSecretInstanceLabels,
} from "../secret-instance-labels";
import type { PhiRuntimeModuleDefinition } from "../../../types/cms-plugins";

type PhiModuleIdentity = Pick<PhiRuntimeModuleDefinition, "moduleId" | "sourceLocale">;

/**
 * The words of a Credentials Page and of its dialogs, in English, the owning Module's source language. A
 * Label Set belongs to one Module (its key carries the Module), so each Module defines its own over these.
 */
function defineLabelSet(identity: PhiModuleIdentity, presetKey: string) {
  return definePhiRuntimeModuleLabelSet(identity, {
  key: `preset:${presetKey}`,
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    page_title: "Credentials",
    panel_title: "Credentials of the Add-ons",
    panel_description: definePhiMessageLabel("Passwords, API keys and other secrets the Add-ons use, entered here and stored encrypted. Their values are never shown again; replacing writes the whole set."),
    intra_panel_description: definePhiMessageLabel("The credentials your Add-ons let their Managers keep, entered here and stored encrypted. Their values are never shown again; replacing writes the whole set."),
    intra_empty_text: definePhiMessageLabel("No credentials you can manage. An Add-on lets its Managers keep the credentials it needs here."),
    table_label: "Credentials",
    column_label: "Label",
    column_kind: "Kind",
    column_addon: "Add-on",
    column_status: "Status",
    column_version: "Version",
    column_rotated: "Last rotated",
    column_used: "Last used",
    column_bound: "Used by",
    column_shared: "Shared with",
    column_public: "Public fields",
    status_active: "Active",
    status_withdrawn: "Withdrawn",
    status_unused: "Unused",
    filter_status: "Status",
    filter_status_all: "All",
    search_placeholder: "Search credentials",
    footer: definePhiCountLabel({ one: "%1 credential", other: "%1 credentials" }, PHI_TR_CTX_WEB_UI_MESSAGE),
    empty_title: definePhiMessageLabel("No credentials yet."),
    empty_text: definePhiMessageLabel("Create one for an Add-on that declares a kind of credential."),
    action_create: "New credential",
    action_replace: "Replace values",
    action_withdraw: "Withdraw",
    action_share: "Share",
    action_delete: "Delete",
    confirm_cancel: "Cancel",
    public_field_line: "%1: %2",
    delete_title: definePhiMessageLabel("Delete this credential?"),
    delete_text: definePhiMessageLabel("Its values and its grants are removed for good. Nothing may use it: Core refuses while an Add-on says it does, and then it can only be withdrawn."),
    delete_ok: "Delete",
    withdraw_title: definePhiMessageLabel("Withdraw this credential?"),
    withdraw_text: definePhiMessageLabel("Its values are deleted and cannot be read again; the entry and its history stay. Whatever uses it stops working until a new credential is entered."),
    withdraw_bound_text: definePhiMessageLabel("In use by %1. Whatever uses it stops working until a new credential is entered."),
    withdraw_type_prompt: definePhiMessageLabel("Type the label %1 to confirm."),
    withdraw_type_field: "Label",
    withdraw_ok: "Withdraw",
    share_title: definePhiMessageLabel("Share this credential"),
    share_text: definePhiMessageLabel("An Add-on it is granted to can read these values, and nothing else of this credential. Revoking ends it at once."),
    share_none: definePhiMessageLabel("It is not shared with any Add-on."),
    share_no_candidates: definePhiMessageLabel("No other Add-on declares a use of this kind."),
    share_choose: "Choose an Add-on",
    share_grant: "Grant",
    share_revoke: "Revoke",
    share_close: "Close",
    share_with: "Shared with",
    picker_choose: "Choose a credential",
    picker_new: "New",
    dialog_create_title: "New credential",
    dialog_replace_title: "Replace credential",
    dialog_label: "Label",
    dialog_kind: "Kind",
    dialog_stored: "•••••••• stored",
    dialog_save: "Save",
    dialog_replace_save: "Replace",
    dialog_replace_note: definePhiMessageLabel("Replacing writes the whole set: enter every secret again. An optional field left empty is cleared."),
    dialog_replace_affects: definePhiMessageLabel("This changes what uses it from the next call on: %1."),
    dialog_field_required: definePhiMessageLabel("%1 is required."),
    dialog_no_kinds: definePhiMessageLabel("No Add-on offers a kind of credential you may manage."),
    error_invalid: definePhiMessageLabel("The credential was refused."),
    error_forbidden: definePhiMessageLabel("You may not do this with this credential."),
    error_not_found: definePhiMessageLabel("This credential no longer exists."),
    error_conflict: definePhiMessageLabel("The credential is in a state that does not allow this."),
    error_conflict_bound: definePhiMessageLabel("It is in use by %1. Withdraw it instead, or let the Add-on stop using it first."),
    error_conflict_withdrawn: definePhiMessageLabel("It is withdrawn and cannot be replaced. Create a new credential."),
    error_key_version: definePhiMessageLabel("The server's encryption key is of the old format. The host operator rotates it with phis secret rotate-key before credentials can be stored."),
    error_unreadable: definePhiMessageLabel("The credential could not be processed."),
    error_network: definePhiMessageLabel("The server could not be reached."),
  },
  });
}

async function readLabels(options: PhiGlobalTranslatorOptions, labelSet: ReturnType<typeof defineLabelSet>) {
  const labels = await getPhiLabelSet(options, labelSet);
  const secret: PhiSecretInstanceLabels = {
    ...PHI_SECRET_INSTANCE_DEFAULT_LABELS,
    choose: labels.picker_choose,
    newCredential: labels.picker_new,
    statusActive: labels.status_active,
    statusWithdrawn: labels.status_withdrawn,
    statusUnused: labels.status_unused,
    createTitle: labels.dialog_create_title,
    replaceTitle: labels.dialog_replace_title,
    fieldLabel: labels.dialog_label,
    fieldKind: labels.dialog_kind,
    stored: labels.dialog_stored,
    save: labels.dialog_save,
    replaceSave: labels.dialog_replace_save,
    cancel: labels.confirm_cancel,
    replaceNote: labels.dialog_replace_note,
    replaceAffects: labels.dialog_replace_affects,
    fieldRequired: labels.dialog_field_required,
    noKinds: labels.dialog_no_kinds,
    errorInvalid: labels.error_invalid,
    errorForbidden: labels.error_forbidden,
    errorNotFound: labels.error_not_found,
    errorConflict: labels.error_conflict,
    errorConflictBound: labels.error_conflict_bound,
    errorConflictWithdrawn: labels.error_conflict_withdrawn,
    errorKeyVersion: labels.error_key_version,
    errorUnreadable: labels.error_unreadable,
    errorNetwork: labels.error_network,
  };
  return {
    pageTitle: labels.page_title,
    panelTitle: labels.panel_title,
    panelDescription: labels.panel_description,
    intraPanelDescription: labels.intra_panel_description,
    intraEmptyText: labels.intra_empty_text,
    tableLabel: labels.table_label,
    columns: {
      label: labels.column_label,
      kind: labels.column_kind,
      addon: labels.column_addon,
      status: labels.column_status,
      version: labels.column_version,
      rotated: labels.column_rotated,
      used: labels.column_used,
      bound: labels.column_bound,
      shared: labels.column_shared,
      publicFields: labels.column_public,
    },
    statuses: { active: labels.status_active, withdrawn: labels.status_withdrawn, unused: labels.status_unused },
    filterStatus: labels.filter_status,
    filterStatusAll: labels.filter_status_all,
    searchPlaceholder: labels.search_placeholder,
    footer: labels.footer,
    emptyTitle: labels.empty_title,
    emptyText: labels.empty_text,
    actions: {
      create: labels.action_create,
      replace: labels.action_replace,
      withdraw: labels.action_withdraw,
      share: labels.action_share,
      delete: labels.action_delete,
    },
    confirmCancel: labels.confirm_cancel,
    publicFieldLine: labels.public_field_line,
    delete: { title: labels.delete_title, text: labels.delete_text, ok: labels.delete_ok },
    secret,
    widget: {
      withdrawTitle: labels.withdraw_title,
      withdrawText: labels.withdraw_text,
      withdrawBoundText: labels.withdraw_bound_text,
      typePrompt: labels.withdraw_type_prompt,
      typeField: labels.withdraw_type_field,
      withdrawOk: labels.withdraw_ok,
      cancel: labels.confirm_cancel,
      shareTitle: labels.share_title,
      shareText: labels.share_text,
      shareNone: labels.share_none,
      shareNoCandidates: labels.share_no_candidates,
      shareChoose: labels.share_choose,
      shareGrant: labels.share_grant,
      shareRevoke: labels.share_revoke,
      shareClose: labels.share_close,
      shareWith: labels.share_with,
      secret,
    },
  };
}

/** The Credentials Page's reader for one Module: the Label Set is defined once, here, under its identity. */
export function definePhiCredentialsPageLabels(identity: PhiModuleIdentity, presetKey: string) {
  const labelSet = defineLabelSet(identity, presetKey);
  return (options: PhiGlobalTranslatorOptions) => readLabels(options, labelSet);
}

export type PhiCredentialsPageLabels = Awaited<ReturnType<ReturnType<typeof definePhiCredentialsPageLabels>>>;
export type PhiCredentialsWidgetLabels = PhiCredentialsPageLabels["widget"];
