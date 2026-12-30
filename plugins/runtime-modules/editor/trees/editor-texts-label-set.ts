import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiCountLabel, definePhiRuntimeModuleLabelSet, definePhiMessageLabel, getPhiLabelSet } from "../../../../gateway/label-set";
import { PHI_EDITOR_RUNTIME_MODULE_IDENTITY } from "../ids";

/** What the Texts page in the Editor says: its Table, its filters, its row acts and its dialog. */
const PHI_EDITOR_TEXTS_PAGE_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_EDITOR_RUNTIME_MODULE_IDENTITY, {
  key: "preset:editor-texts-page",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    widget_label: "texts",
    title: "Texts",
    column_text: "Text",
    column_where: "Where",
    column_state: "State",
    column_by: "Written by",
    column_at: "When",
    footer: definePhiCountLabel({ one: "%1 text", other: "%1 texts" }),
    state_draft: "Draft",
    state_submitted: "Submitted",
    state_published: "Published",
    state_withdrawn: "Withdrawn",
    filter_state: "State",
    filter_area: "Area",
    filter_all: "All",
    area_public: "Public",
    area_app: "App",
    area_accounting: "Accounting",
    area_admin: "Admin",
    area_editor: "Editor",
    area_intra: "Intra",
    area_builder: "Builder",
    search_placeholder: "Search in the texts",
    action_edit: "Edit",
    action_submit: "Submit",
    action_publish: "Publish",
    action_send_back: "Send back",
    action_withdraw_submission: "Withdraw submission",
    action_take_off_live: "Take off the live Site",
    action_open: "Open on Page",
    submit_title: "Submit this text",
    submit_description: definePhiMessageLabel("A Publisher sees it in Releases. Nothing goes live until then."),
    publish_title: "Publish this text",
    publish_description: definePhiMessageLabel(
      "The current words go live now, whoever wrote them. The Page they stand on is not changed.",
    ),
    send_back_title: "Send this back",
    send_back_description: definePhiMessageLabel(
      "The submission is withdrawn and nothing is published. The words stay as they were written.",
    ),
    withdraw_submission_title: "Withdraw this submission",
    take_off_live_title: "Take this text off the live Site",
    take_off_live_description: definePhiMessageLabel(
      "The text is no longer shown on the live Site: its Page shows the text it shipped with, or nothing where " +
        "there is none. The words stay, and you can publish them again from this row.",
    ),
    empty_title: definePhiMessageLabel("No texts yet."),
    empty_text: definePhiMessageLabel("Texts a Module ships appear here once changed. Find them on their Page."),
    dialog_title: "Edit text",
    form_value: "Text",
    form_description: definePhiMessageLabel(
      "Markdown and HTML show here as their source. Open the text on its Page to edit it as it looks. " +
        "A changed text is new to the translations.",
    ),
    form_required: definePhiMessageLabel("A text is required."),
    form_save: "Save",
    form_saving: "Saving",
    form_cancel: "Cancel",
    form_save_error: definePhiMessageLabel("The text could not be saved."),
  },
});

export async function getPhiEditorTextsPageLabels(options: PhiGlobalTranslatorOptions) {
  const labels = await getPhiLabelSet(options, PHI_EDITOR_TEXTS_PAGE_LABEL_SET);
  return {
    widgetLabel: labels.widget_label,
    title: labels.title,
    columns: {
      text: labels.column_text,
      where: labels.column_where,
      state: labels.column_state,
      by: labels.column_by,
      at: labels.column_at,
    },
    footer: labels.footer,
    states: {
      draft: labels.state_draft,
      submitted: labels.state_submitted,
      published: labels.state_published,
      withdrawn: labels.state_withdrawn,
    },
    filters: { state: labels.filter_state, area: labels.filter_area, all: labels.filter_all },
    areas: {
      public: labels.area_public,
      app: labels.area_app,
      accounting: labels.area_accounting,
      admin: labels.area_admin,
      editor: labels.area_editor,
      intra: labels.area_intra,
      builder: labels.area_builder,
    } as Record<string, string>,
    searchPlaceholder: labels.search_placeholder,
    actions: {
      edit: labels.action_edit,
      submit: labels.action_submit,
      publish: labels.action_publish,
      sendBack: labels.action_send_back,
      withdrawSubmission: labels.action_withdraw_submission,
      takeOffLive: labels.action_take_off_live,
      open: labels.action_open,
    },
    submit: { title: labels.submit_title, description: labels.submit_description },
    publish: { title: labels.publish_title, description: labels.publish_description },
    sendBack: { title: labels.send_back_title, description: labels.send_back_description },
    // Sending back and withdrawing do the same to the text, so one sentence says both.
    withdrawSubmission: { title: labels.withdraw_submission_title, description: labels.send_back_description },
    takeOffLive: { title: labels.take_off_live_title, description: labels.take_off_live_description },
    empty: { title: labels.empty_title, text: labels.empty_text },
    dialogTitle: labels.dialog_title,
    form: {
      value: labels.form_value,
      description: labels.form_description,
      required: labels.form_required,
      save: labels.form_save,
      saving: labels.form_saving,
      cancel: labels.form_cancel,
      saveError: labels.form_save_error,
    },
  };
}
