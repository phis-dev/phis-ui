import { PHIS_SITE_ADDON_REQUEST_NOTE_MAX } from "@phis/contracts/addon";

import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import { PHI_ADMIN_RUNTIME_MODULE_ID } from "../../../plugins/runtime-modules/admin/ids";
import type {
  PhiFormDescriptor,
  PhiFormHandlerProviderDescriptor,
} from "../../../types";
import { createPhiFormId } from "../../../types/form-id";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
  createPhiSharedFormProviderKey,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { phiFormLabel as label } from "../../../components/forms/form-descriptor-text";

export const PHI_ADMIN_SETTINGS_FORM_IDS = {
  general: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "admin/settings-general"),
  addonRequest: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "admin/addon-request"),
} as const;

const PHI_ADMIN_SETTINGS_FORM_HANDLER_KEYS = {
  general: "site.admin.settings",
  addonRequest: "site.admin.addon-request",
} as const;

const LABEL_SET_KEY = "@phis/ui/modules/admin/labels/settings" as const;

const required = (key: string, fallback: string) => ({
  providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.required,
  message: label(key, fallback),
} as const);

const PHI_ADMIN_SETTINGS_GENERAL_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_ADMIN_SETTINGS_FORM_IDS.general,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    {
      key: "name",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("name", "Site name"),
      autoComplete: "organization",
      validation: [required("nameRequired", "Site name is required.")],
    },
    {
      key: "hostname",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("hostname", "Hostname"),
      autoComplete: "off",
      validation: [required("hostnameRequired", "Hostname is required.")],
    },
    {
      key: "publicBaseUrl",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.url,
      label: label("publicBaseUrl", "Public base URL"),
      autoComplete: "url",
      validation: [
        required("publicBaseUrlRequired", "Public base URL is required."),
        {
          providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.url,
          message: label("publicBaseUrlInvalid", "Please provide a valid public base URL."),
        },
      ],
    },
    {
      key: "supportEmail",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.email,
      label: label("supportEmail", "Support email"),
      autoComplete: "email",
      validation: [
        required("supportEmailRequired", "Support email is required."),
        {
          providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.email,
          message: label("supportEmailInvalid", "Please provide a valid support email address."),
        },
      ],
    },
  ],
  layout: {
    gap: { compact: "sm", medium: "base" },
  },
};

const loadLabels = createPhiFormLabelSetLoader(
  () => import("../../../components/widgets/label-sets/admin-settings").then((module) => module.getPhiAdminSettingsWidgetLabels),
  (labels) => ({
    name: labels.fields.siteName,
    nameRequired: labels.feedback.requiredSiteName,
    hostname: labels.fields.hostname,
    hostnameRequired: labels.feedback.requiredHostname,
    publicBaseUrl: labels.fields.publicBaseUrl,
    publicBaseUrlRequired: labels.feedback.requiredPublicBaseUrl,
    publicBaseUrlInvalid: labels.feedback.errorInvalidPublicBaseUrl,
    supportEmail: labels.fields.supportEmail,
    supportEmailRequired: labels.feedback.requiredSupportEmail,
    supportEmailInvalid: labels.feedback.errorInvalidSupportEmail,
    actions: { submitLabel: labels.submitLabel },
  }),
);

/** Core's `PHIS_ADDON_ID_PATTERN`. */
const ADDON_ID_PATTERN = "^@[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*$";

/** Asking the operator for an Add-on (`PhisSiteAddonRequestInput`); Core's refusals by their `code`. */
export const PHI_ADMIN_ADDON_REQUEST_FORM_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_ADMIN_SETTINGS_FORM_IDS.addonRequest,
  labelSetKey: "@phis/ui/modules/admin/labels/addon-requests",
  fields: [
    {
      key: "addonId",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("field_addon", "Add-on id"),
      description: label("field_addon_hint", "The package name of the Add-on, such as @scope/name."),
      autoComplete: "off",
      validation: [
        required("field_addon_required", "Name the Add-on."),
        {
          providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.pattern,
          message: label("field_addon_pattern", "Write it as @scope/name, in lower-case letters, digits and hyphens."),
          config: { source: ADDON_ID_PATTERN },
        },
      ],
    },
    {
      key: "note",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.textarea,
      label: label("field_note", "Note"),
      description: label("field_note_hint", "What you need it for. The operator reads this."),
      validation: [{
        providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.maxLength,
        message: label("field_note_length", "At most 500 characters."),
        config: { max: PHIS_SITE_ADDON_REQUEST_NOTE_MAX },
      }],
    },
  ],
  layout: {
    gap: { compact: "sm", medium: "base" },
  },
  errors: {
    already_requested: label("error_already_requested", "An open request for this Add-on exists."),
    already_enabled: label("error_already_enabled", "The Site has this Add-on already."),
    too_many_open: label("error_too_many_open", "The Site has 10 open requests already. Withdraw one first."),
    too_many_today: label("error_too_many_today", "The Site has made 20 requests within a day. Try again tomorrow."),
  },
};

const loadAddonRequestLabels = createPhiFormLabelSetLoader(
  () => import("./trees/admin-addon-requests-label-set").then((module) => module.getPhiAdminAddonRequestsLabels),
);

export const PHI_ADMIN_RUNTIME_MODULE_FORMS = [
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    areas: ["admin"],
    formId: PHI_ADMIN_SETTINGS_FORM_IDS.general,
    version: 1,
    flags: 0,
    title: "General site settings",
    description: "Site identity, public base URL, and support contact for the current site.",
    category: "forms",
    tags: ["settings", "site", "admin"],
    descriptor: PHI_ADMIN_SETTINGS_GENERAL_FORM_DESCRIPTOR,
    submitHandlerKey: PHI_ADMIN_SETTINGS_FORM_HANDLER_KEYS.general,
    loadLabels,
  }),
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
    areas: ["admin"],
    formId: PHI_ADMIN_SETTINGS_FORM_IDS.addonRequest,
    version: 1,
    flags: 0,
    title: "Request an Add-on",
    description: "Ask the operator for an Add-on this Site does not have.",
    category: "forms",
    tags: ["settings", "add-ons", "admin"],
    descriptor: PHI_ADMIN_ADDON_REQUEST_FORM_DESCRIPTOR,
    submitHandlerKey: PHI_ADMIN_SETTINGS_FORM_HANDLER_KEYS.addonRequest,
    loadLabels: loadAddonRequestLabels,
  }),
] as const;

export const PHI_ADMIN_SETTINGS_FORM_HANDLER_PROVIDER_DESCRIPTORS = [{
  key: createPhiSharedFormProviderKey("handler", "admin-settings-general"),
  ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
  title: "Admin site settings",
  phase: "submit",
  handlerKey: PHI_ADMIN_SETTINGS_FORM_HANDLER_KEYS.general,
  category: "site",
  transport: "relay",
  method: "PATCH",
  endpointKey: null,
  upstreamPath: "/api/site/admin/settings",
  csrfPath: null,
  requiresCsrf: false,
  credentialPolicy: "site-session",
}, {
  key: createPhiSharedFormProviderKey("handler", "admin-addon-request"),
  ownerModuleId: PHI_ADMIN_RUNTIME_MODULE_ID,
  title: "Add-on request",
  phase: "submit",
  handlerKey: PHI_ADMIN_SETTINGS_FORM_HANDLER_KEYS.addonRequest,
  category: "site",
  transport: "relay",
  method: "POST",
  endpointKey: null,
  upstreamPath: "/api/site/admin/addon-requests",
  csrfPath: null,
  requiresCsrf: false,
  credentialPolicy: "site-session",
}] satisfies readonly PhiFormHandlerProviderDescriptor[];
