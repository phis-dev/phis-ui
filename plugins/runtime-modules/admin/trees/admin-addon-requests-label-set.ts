import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiCountLabel, definePhiMessageLabel, definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../../gateway/label-set";
import { PHI_ADMIN_RUNTIME_MODULE_IDENTITY } from "../ids";

/** The words of the `Add-ons` panel of the Admin's General settings and of its request dialog. */
const PHI_ADMIN_ADDON_REQUESTS_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_ADMIN_RUNTIME_MODULE_IDENTITY, {
  key: "@phis/ui/modules/admin/labels/addon-requests",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    panel_title: "Add-ons",
    panel_description: definePhiMessageLabel("Ask the operator for an Add-on this Site does not have. A Site holds at most 10 open requests and makes at most 20 within a day."),
    empty: definePhiMessageLabel("No requests."),
    footer: definePhiCountLabel({ one: "%1 request", other: "%1 requests" }),
    column_addon: "Add-on",
    column_name: "Name",
    column_note: "Note",
    column_status: "Status",
    column_answer: "Answer",
    column_requested_by: "Requested by",
    column_created: "Requested",
    column_closed: "Closed",
    status_open: "Open",
    status_fulfilled: "Fulfilled",
    status_declined: "Declined",
    status_withdrawn: "Withdrawn",
    add_label: "Request an Add-on",
    add_submit: "Send request",
    add_saved: definePhiMessageLabel("Request sent."),
    withdraw_label: "Withdraw",
    withdraw_title: definePhiMessageLabel("Withdraw this request?"),
    withdraw_text: definePhiMessageLabel("The operator no longer sees it as open."),
    withdraw_ok: "Withdraw",
    cancel: "Cancel",
    error_closed: definePhiMessageLabel("This request is closed already."),
    error_not_found: definePhiMessageLabel("This request no longer exists."),
    field_addon: "Add-on id",
    field_addon_hint: definePhiMessageLabel("The package name of the Add-on, such as @scope/name."),
    field_addon_required: definePhiMessageLabel("Name the Add-on."),
    field_addon_pattern: definePhiMessageLabel("Write it as @scope/name, in lower-case letters, digits and hyphens."),
    field_note: "Note",
    field_note_hint: definePhiMessageLabel("What you need it for. The operator reads this."),
    field_note_length: definePhiMessageLabel("At most 500 characters."),
    error_already_requested: definePhiMessageLabel("An open request for this Add-on exists."),
    error_already_enabled: definePhiMessageLabel("The Site has this Add-on already."),
    error_too_many_open: definePhiMessageLabel("The Site has 10 open requests already. Withdraw one first."),
    error_too_many_today: definePhiMessageLabel("The Site has made 20 requests within a day. Try again tomorrow."),
  },
});

export async function getPhiAdminAddonRequestsLabels(options: PhiGlobalTranslatorOptions) {
  return getPhiLabelSet(options, PHI_ADMIN_ADDON_REQUESTS_LABEL_SET);
}
