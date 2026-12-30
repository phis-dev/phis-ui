import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiCountLabel, definePhiMessageLabel, definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../../gateway/label-set";
import { PHI_ADMIN_RUNTIME_MODULE_IDENTITY } from "../ids";

/** The words of the Settings page `Well-known files` and of its upload dialog. */
const PHI_ADMIN_WELL_KNOWN_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_ADMIN_RUNTIME_MODULE_IDENTITY, {
  key: "@phis/ui/modules/admin/labels/well-known",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    page_title: "Well-known files",
    panel_title: "Well-known files",
    panel_description: definePhiMessageLabel("Files this Site answers under /.well-known/ on each of its addresses: app associations, password autofill, domain verifications, security.txt. They prove control of the domain. At most 20 files of 128 KiB each."),
    empty: definePhiMessageLabel("No files."),
    footer: definePhiCountLabel({ one: "%1 file", other: "%1 files" }),
    column_name: "File",
    column_type: "Type",
    column_bytes: "Bytes",
    column_updated: "Changed",
    upload_label: "Upload file",
    replace_label: "Replace",
    remove_label: "Remove",
    remove_title: definePhiMessageLabel("Remove this file?"),
    remove_text: definePhiMessageLabel("The Site stops answering at this address. Whatever checks it, such as an app or a domain verification, will no longer find it."),
    remove_ok: "Remove",
    cancel: "Cancel",
    upload_title: "Upload a well-known file",
    overwrite_title: "Replace %1?",
    overwrite_text: definePhiMessageLabel("The Site answers with the new file from now on. Whatever checks it, such as an app or a domain verification, may no longer accept it."),
    replace_title: "Replace %1",
    upload_ok: "Upload",
    choose_file: "Choose file",
    chosen_file: "Chosen: %1",
    file_missing: definePhiMessageLabel("Choose a file."),
    uploaded: definePhiMessageLabel("File saved."),
    field_name: "Name",
    field_name_hint: definePhiMessageLabel("The path after /.well-known/, up to four parts separated by a slash, such as security.txt."),
    field_name_required: definePhiMessageLabel("Name the file."),
    field_type: "Content type",
    field_type_hint: definePhiMessageLabel("Needed only where the name does not say it: .json, .txt, .xml and apple-app-site-association do."),
    field_type_auto: "From the file name",
    error_failed: definePhiMessageLabel("The file was not saved."),
    error_invalid_body: definePhiMessageLabel("The file could not be read as sent."),
    error_invalid_name: definePhiMessageLabel("This name is not allowed: at most four parts and 128 characters, each part starting with a letter or digit and holding letters, digits, dots, underscores and hyphens."),
    error_reserved_name: definePhiMessageLabel("acme-challenge and change-password are reserved and cannot be stored as files."),
    error_empty_file: definePhiMessageLabel("The file is empty."),
    error_file_too_large: definePhiMessageLabel("A file is at most 128 KiB."),
    error_too_many_files: definePhiMessageLabel("The Site holds 20 files already. Remove one first."),
    error_content_type_required: definePhiMessageLabel("This name does not say what the file is. Choose a content type."),
    error_invalid_content_type: definePhiMessageLabel("This content type does not fit the file name."),
    error_invalid_json: definePhiMessageLabel("The file is not valid JSON in UTF-8 without a byte order mark."),
    error_invalid_text: definePhiMessageLabel("The file is not UTF-8 text."),
    error_markup_refused: definePhiMessageLabel("This XML is refused. It may hold elements, text and comments only, in UTF-8: no DTD, processing instruction or CDATA, no W3C namespace other than XMLSchema-instance, and no html, svg or script element."),
    error_not_found: definePhiMessageLabel("This file no longer exists."),
  },
});

export async function getPhiAdminWellKnownLabels(options: PhiGlobalTranslatorOptions) {
  return getPhiLabelSet(options, PHI_ADMIN_WELL_KNOWN_LABEL_SET);
}
