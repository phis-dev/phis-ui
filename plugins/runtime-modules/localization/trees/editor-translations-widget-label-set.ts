import "server-only";

import type { PhiCountLabel } from "../../../../helpers/translation-format";
import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiCountLabel, definePhiRuntimeModuleLabelSet, definePhiMessageLabel, getPhiLabelSet } from "../../../../gateway/label-set";
import { PHI_LOCALIZATION_RUNTIME_MODULE_IDENTITY } from "../ids";

const PHI_EDITOR_TRANSLATIONS_WIDGET_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_LOCALIZATION_RUNTIME_MODULE_IDENTITY, {
  key: "widget:editor-translations",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    title: "Translations",
    description: definePhiMessageLabel("Edit translated site messages for the selected language."),
    source_locale_label: "Source language",
    target_locale_label: "Target language",
    context_label: "Context",
    status_label: "Status",
    search_placeholder: "Search source, context, or translation",
    reset_label: "Reset",
    refresh_label: "Refresh",
    status_all: "All",
    status_missing: "Missing",
    status_translated: "Translated",
    row_missing: "Missing",
    row_translated: "Translated",
    column_source: "Source",
    column_context: "Context",
    column_status: "Status",
    column_translation: "Translation",
    column_updated: "Updated",
    column_actions: "Actions",
    action_edit: "Edit",
    action_save: "Save",
    action_saving: "Saving...",
    action_cancel: "Cancel",
    action_delete: "Delete",
    translation_placeholder: "Enter translation",
    delete_title: "Delete translation",
    delete_description: definePhiMessageLabel("Delete this translated variant?"),
    delete_selected_label: "Delete selected",
    delete_selected_title: definePhiMessageLabel("Delete %1 selected translations?"),
    delete_selected_description: definePhiMessageLabel("The selected translated variants will be deleted permanently."),
    delete_selected_failed: definePhiMessageLabel("%1 of %2 translations could not be deleted."),
    empty_title: definePhiMessageLabel("No translations found."),
    empty_text: definePhiMessageLabel("No source messages match the current filters."),
    footer_count: definePhiCountLabel({ one: "%1 source message", other: "%1 source messages" }),
    load_error: definePhiMessageLabel("Failed to load translations."),
    save_error: definePhiMessageLabel("Failed to save translation."),
    required_translation: definePhiMessageLabel("A translation is required."),
    delete_error: definePhiMessageLabel("Failed to delete translation."),
    save_success: definePhiMessageLabel("Translation saved."),
    delete_success: definePhiMessageLabel("Translation deleted."),
  },
});

export async function getPhiEditorTranslationsWidgetLabels(
  options: PhiGlobalTranslatorOptions,
): Promise<PhiEditorTranslationsWidgetLabels> {
  const labels = await getPhiLabelSet(options, PHI_EDITOR_TRANSLATIONS_WIDGET_LABEL_SET);
  return {
    title: labels.title,
    description: labels.description,
    sourceLocaleLabel: labels.source_locale_label,
    targetLocaleLabel: labels.target_locale_label,
    contextLabel: labels.context_label,
    statusLabel: labels.status_label,
    searchPlaceholder: labels.search_placeholder,
    resetLabel: labels.reset_label,
    refreshLabel: labels.refresh_label,
    statuses: {
      all: labels.status_all,
      missing: labels.status_missing,
      translated: labels.status_translated,
    },
    rowStatus: {
      missing: labels.row_missing,
      translated: labels.row_translated,
    },
    columns: {
      source: labels.column_source,
      context: labels.column_context,
      status: labels.column_status,
      translation: labels.column_translation,
      updated: labels.column_updated,
      actions: labels.column_actions,
    },
    actions: {
      edit: labels.action_edit,
      save: labels.action_save,
      saving: labels.action_saving,
      cancel: labels.action_cancel,
      delete: labels.action_delete,
    },
    translationPlaceholder: labels.translation_placeholder,
    deleteSelectedLabel: labels.delete_selected_label,
    delete: {
      title: labels.delete_title,
      description: labels.delete_description,
      selectedTitle: labels.delete_selected_title,
      selectedDescription: labels.delete_selected_description,
      selectedFailed: labels.delete_selected_failed,
    },
    empty: {
      title: labels.empty_title,
      text: labels.empty_text,
    },
    footer: labels.footer_count,
    feedback: {
      saveSuccess: labels.save_success,
      deleteSuccess: labels.delete_success,
    },
    errors: {
      load: labels.load_error,
      save: labels.save_error,
      delete: labels.delete_error,
      requiredTranslation: labels.required_translation,
    },
  };
}

export type PhiEditorTranslationsWidgetLabels = {
  title: string;
  description: string;
  sourceLocaleLabel: string;
  targetLocaleLabel: string;
  contextLabel: string;
  statusLabel: string;
  searchPlaceholder: string;
  resetLabel: string;
  refreshLabel: string;
  statuses: {
    all: string;
    missing: string;
    translated: string;
  };
  rowStatus: {
    missing: string;
    translated: string;
  };
  columns: {
    source: string;
    context: string;
    status: string;
    translation: string;
    updated: string;
    actions: string;
  };
  actions: {
    edit: string;
    save: string;
    saving: string;
    cancel: string;
    delete: string;
  };
  translationPlaceholder: string;
  deleteSelectedLabel: string;
  delete: {
    title: string;
    description: string;
    selectedTitle: string;
    selectedDescription: string;
    /** %1 of %2 translations the bulk delete could not remove. */
    selectedFailed: string;
  };
  empty: {
    title: string;
    text: string;
  };
  /** The Table's footer; %1 the source messages the query finds. */
  footer: PhiCountLabel;
  feedback: {
    saveSuccess: string;
    deleteSuccess: string;
  };
  errors: {
    load: string;
    save: string;
    delete: string;
    requiredTranslation: string;
  };
};
