import "server-only";

import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../../gateway/tr";
import { definePhiMessageLabel, definePhiRuntimeModuleLabelSet, getPhiLabelSet } from "../../../../gateway/label-set";
import { PHI_APP_RUNTIME_MODULE_IDENTITY } from "../ids";

/**
 * What the account's addresses say: the panel, the tiles' marks and acts, and the two dialogs that add an
 * address and change one. One set for all of it, because the Forms and the tiles name the same parts.
 */
const PHI_APP_ADDRESSES_LABEL_SET = definePhiRuntimeModuleLabelSet(PHI_APP_RUNTIME_MODULE_IDENTITY, {
  key: "preset:account-addresses",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    panel_title: "Addresses",
    panel_description: definePhiMessageLabel("Where invoices are made out to and orders are sent on this site."),
    table_label: "addresses",
    purpose_billing: "Billing address",
    purpose_shipping: "Shipping address",
    purpose_default_billing: "Default billing address",
    purpose_default_shipping: "Default shipping address",
    purpose_paper_documents: "Documents by post",
    empty_title: definePhiMessageLabel("No address yet."),
    empty_text: definePhiMessageLabel("Add one for invoices or deliveries; it is kept for this site only."),
    action_add: "Add address",
    action_edit: "Change",
    action_default_billing: "Use for billing by default",
    action_default_shipping: "Use for shipping by default",
    action_remove: "Remove",
    remove_title: "Remove this address?",
    remove_text: definePhiMessageLabel("It is gone from your account. An order or invoice made out to it keeps it."),
    confirm_ok: "Remove",
    cancel: "Cancel",
    save: "Save",
    add_title: "Add address",
    edit_title: "Change address",
    field_name: "Name",
    field_name_required: "Enter the name the address is made out to.",
    field_company: "Company",
    field_line1: "Street and number",
    field_line1_required: "Enter the street and number.",
    field_line2: "Address line 2",
    field_postal_code: "Postal code",
    field_city: "City",
    field_city_required: "Enter the city.",
    field_region: "Region",
    field_country: "Country",
    field_email: "Email",
    field_phone: "Phone",
    field_email_invalid: "Enter an email address like name@example.com.",
    field_country_required: "Choose the country.",
    field_too_long: definePhiMessageLabel("%1 takes at most %2 characters."),
    field_purposes: "Used for",
    field_billing: "Billing address",
    field_shipping: "Shipping address",
    field_default_billing: "Default for billing",
    field_default_shipping: "Default for shipping",
    field_paper_documents: "Billing documents by post",
    field_paper_documents_hint: definePhiMessageLabel("Invoices, reminders and credit notes to this address come on paper instead of by email."),
    success_title: "Address saved",
    success_text: definePhiMessageLabel("Your address has been saved."),
  },
});

export async function getPhiAppAddressesLabels(options: PhiGlobalTranslatorOptions) {
  const labels = await getPhiLabelSet(options, PHI_APP_ADDRESSES_LABEL_SET);
  return {
    panel: { title: labels.panel_title, description: labels.panel_description },
    tableLabel: labels.table_label,
    purposes: {
      billing: labels.purpose_billing,
      shipping: labels.purpose_shipping,
      defaultBilling: labels.purpose_default_billing,
      defaultShipping: labels.purpose_default_shipping,
      paperDocuments: labels.purpose_paper_documents,
    },
    empty: { title: labels.empty_title, text: labels.empty_text },
    actions: {
      add: labels.action_add,
      edit: labels.action_edit,
      defaultBilling: labels.action_default_billing,
      defaultShipping: labels.action_default_shipping,
      remove: labels.action_remove,
    },
    remove: { title: labels.remove_title, text: labels.remove_text, ok: labels.confirm_ok },
    cancel: labels.cancel,
    save: labels.save,
    addTitle: labels.add_title,
    editTitle: labels.edit_title,
    // The address field's words under its own keys (PHI_FORM_ADDRESS_LABEL_KEYS), the purposes' beside them.
    form: {
      addressName: labels.field_name,
      addressNameRequired: labels.field_name_required,
      addressCompanyName: labels.field_company,
      addressLine1: labels.field_line1,
      addressLine1Required: labels.field_line1_required,
      addressLine2: labels.field_line2,
      addressPostalCode: labels.field_postal_code,
      addressCity: labels.field_city,
      addressCityRequired: labels.field_city_required,
      addressRegion: labels.field_region,
      addressCountry: labels.field_country,
      addressEmail: labels.field_email,
      addressPhone: labels.field_phone,
      addressEmailInvalid: labels.field_email_invalid,
      addressCountryRequired: labels.field_country_required,
      addressTooLong: labels.field_too_long,
      purposes: labels.field_purposes,
      billing: labels.field_billing,
      shipping: labels.field_shipping,
      defaultBilling: labels.field_default_billing,
      defaultShipping: labels.field_default_shipping,
      paperDocuments: labels.field_paper_documents,
      paperDocumentsHint: labels.field_paper_documents_hint,
      successTitle: labels.success_title,
      successText: labels.success_text,
    },
  };
}
