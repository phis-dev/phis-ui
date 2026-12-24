import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiRuntimeModuleLabelSet, definePhiMessageLabel, getPhiLabelSet } from "../../../../gateway/label-set";
import { PHI_EDITOR_RUNTIME_MODULE_IDENTITY } from "../ids";

/** What the Releases page in the Editor says: its frame, the Table's columns and footer, and its two acts. */
const PHI_EDITOR_RELEASES_PAGE_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_EDITOR_RUNTIME_MODULE_IDENTITY, {
  key: "preset:editor-releases-page",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    widget_label: "releases",
    column_kind: "Kind",
    column_what: "What",
    column_where: "Where",
    column_by: "By",
    column_at: "When",
    column_change: "Change",
    column_empty_texts: "Empty texts",
    column_empty_texts_hint: definePhiMessageLabel("Texts without words and cleared images, which would show nothing."),
    footer: "%1 waiting for publication",
    kind_entry: "Entry",
    kind_page: "Page",
    kind_area: "Area",
    kind_modules: "Modules",
    kind_navigation: "Navigation",
    kind_theme: "Theme",
    kind_text: "Text",
    change_new: "New Page",
    change_update: "Change",
    change_delete: "Deletion",
    change_address: "New address",
    change_ahead: "Draft has moved on",
    submission_changed: definePhiMessageLabel("The submission changed since it was listed. The list was read again."),
    action_publish: "Publish",
    action_reject: "Send back",
    action_open: "Open on Page",
    what_image: "Image",
    done_published: definePhiMessageLabel("Published."),
    done_sent_back: definePhiMessageLabel("Sent back."),
    publish_title: "Publish this",
    publish_description: definePhiMessageLabel(
      "What was submitted goes live now, a Page or Shell with its texts.",
    ),
    reject_title: "Send this back",
    reject_description: definePhiMessageLabel(
      "The submission is withdrawn and nothing is published; the texts of a Page or Shell go back with it. The words stay as they were written.",
    ),
    empty_title: definePhiMessageLabel("Nothing waits for publication."),
    empty_text: definePhiMessageLabel("What is submitted for release appears here."),
  },
});

export async function getPhiEditorReleasesPageLabels(options: PhiGlobalTranslatorOptions) {
  const labels = await getPhiLabelSet(options, PHI_EDITOR_RELEASES_PAGE_LABEL_SET);
  return {
    widgetLabel: labels.widget_label,
    columns: {
      kind: labels.column_kind,
      what: labels.column_what,
      where: labels.column_where,
      by: labels.column_by,
      at: labels.column_at,
      change: labels.column_change,
      emptyTexts: labels.column_empty_texts,
      emptyTextsHint: labels.column_empty_texts_hint,
    },
    footer: labels.footer,
    kinds: {
      entry: labels.kind_entry,
      page: labels.kind_page,
      area: labels.kind_area,
      modules: labels.kind_modules,
      navigation: labels.kind_navigation,
      theme: labels.kind_theme,
      text: labels.kind_text,
    },
    changes: {
      new: labels.change_new,
      update: labels.change_update,
      delete: labels.change_delete,
      address: labels.change_address,
      ahead: labels.change_ahead,
    },
    submissionChanged: labels.submission_changed,
    actions: { publish: labels.action_publish, reject: labels.action_reject, open: labels.action_open },
    image: labels.what_image,
    published: labels.done_published,
    sentBack: labels.done_sent_back,
    publish: { title: labels.publish_title, description: labels.publish_description },
    reject: { title: labels.reject_title, description: labels.reject_description },
    empty: { title: labels.empty_title, text: labels.empty_text },
  };
}
