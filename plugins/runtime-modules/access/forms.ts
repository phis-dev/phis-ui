import {
  PHI_ACCESS_SEND_INTERVAL_MAX_SECONDS,
  PHI_ACCESS_SEND_INTERVAL_MIN_SECONDS,
  PHIS_ACCESS_FIELDS,
  PHIS_ACCESS_RETENTION_MAX_DAYS,
  type PhisAccessField,
} from "@phis/contracts/access-log";
import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import type { PhiFormDescriptor, PhiFormFieldDescriptor } from "../../../types";
import { createPhiFormId } from "../../../types/form-id";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { phiFormLabel as label, phiFormRequired as required } from "../../../components/forms/form-descriptor-text";
import { PHI_ACCESS_FORM_HANDLER_KEYS } from "./form-handlers";
import { PHI_ACCESS_BURST_MAX, PHI_ACCESS_BURST_MIN, PHI_ACCESS_RUNTIME_MODULE_ID } from "./ids";

export const PHI_ACCESS_FORM_IDS = {
  settings: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "access/settings"),
  grant: createPhiFormId(PHI_SHARED_PACKAGE_NAME, "access/grant"),
} as const;

/** The source words of the fields a grant may name, as the Label Set has them. */
const FIELD_NAMES: Readonly<Record<PhisAccessField, string>> = {
  ipPrefix: "Network of the address",
  visitorKey: "Daily visitor key",
  userAgent: "User agent",
};

/**
 * One whole number between Core's bounds. A rule rather than the Control's `min`/`max`: a Control with bounds
 * puts a number out of range back inside them when the field is left, so 5000 would quietly become 300 and
 * be saved, where the reader should be told that 5000 is not offered.
 */
function boundedNumber(
  key: string,
  names: { label: string; unit: string; hint?: string },
  bounds: { min: number; max: number },
): PhiFormFieldDescriptor {
  return {
    key,
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.number,
    label: label(`${key}.label`, names.label),
    ...(names.hint ? { description: label(`${key}.hint`, names.hint) } : {}),
    // The unit belongs to the value, not to the label.
    config: { step: 1, precision: 0, prefix: label(`${key}.unit`, names.unit) },
    validation: [
      ...required(`${key}.required`, "Enter a whole number."),
      {
        providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.number,
        message: label(`${key}.invalid`, `A whole number from ${bounds.min} to ${bounds.max}.`),
        config: { min: bounds.min, max: bounds.max, integer: true },
      },
    ],
  };
}

/**
 * How the Site records and keeps its page requests (`PUT /api/site/admin/access-records`): how long the
 * Site buffers before it posts, how long Core keeps a record, and the two frequencies above which Core marks
 * a record a burst. Four numbers, one Save; the placement binds the Form to the Provider's `settings` record,
 * which it reads when it mounts and again after it saved. Whether the Site records at all is not here: it
 * follows the Module and the grants.
 */
const settingsDescriptor: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_ACCESS_FORM_IDS.settings,
  labelSetKey: "@phis/ui/modules/access/labels/settings",
  fields: [
    boundedNumber(
      "sendIntervalSeconds",
      { label: "Send interval", unit: "seconds", hint: "How long the Site collects page requests before it sends them to Core." },
      { min: PHI_ACCESS_SEND_INTERVAL_MIN_SECONDS, max: PHI_ACCESS_SEND_INTERVAL_MAX_SECONDS },
    ),
    boundedNumber(
      "retentionDays",
      { label: "Keep records for", unit: "days", hint: "How long Core keeps a record before it is forgotten." },
      { min: 1, max: PHIS_ACCESS_RETENTION_MAX_DAYS },
    ),
    boundedNumber(
      "burstAddressPerMinute",
      { label: "Burst per address", unit: "per minute", hint: "Requests from one address above which a record is marked a burst. Ten minutes count five times as much." },
      { min: PHI_ACCESS_BURST_MIN, max: PHI_ACCESS_BURST_MAX },
    ),
    boundedNumber(
      "burstPrefixPerMinute",
      { label: "Burst per network", unit: "per minute", hint: "The same for one network (an IPv4 /24 or an IPv6 /48)." },
      { min: PHI_ACCESS_BURST_MIN, max: PHI_ACCESS_BURST_MAX },
    ),
  ],
  layout: { gap: { compact: "sm", medium: "base" } },
};

/**
 * What one Add-on may read of the Site's access records (`PUT /api/site/admin/access-log-grants/{addonId}`
 * with `{ fields }`): the classes (browser, platform, device, language, referring site) go with any grant, and
 * these are the identifying fields beyond them. The dialog opens on the Add-on's `grant` record, which starts
 * from what is in effect, or from everything the manifest asks where the Add-on holds no grant.
 *
 * Core reads the body strictly: `addonId` fills the address and leaves the body, and the `display` field
 * is not sent. A field the Add-on does not ask for is refused by Core with the list it may be granted.
 */
const grantDescriptor: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_ACCESS_FORM_IDS.grant,
  labelSetKey: "@phis/ui/modules/access/labels/grant",
  fields: [
    { key: "addonId", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    { key: "addon", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.display, label: label("addon", "Add-on") },
    {
      key: "fields",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.checkboxGroup,
      label: label("fields", "Fields"),
      description: label(
        "fieldsHint",
        "The browser, platform, device, language and referring site go with every grant. Tick what the Add-on may read beyond them; only fields it asks for can be granted.",
      ),
      options: PHIS_ACCESS_FIELDS.map((value) => ({ value, label: label(`fieldNames.${value}`, FIELD_NAMES[value]) })),
    },
  ],
  layout: { gap: { compact: "sm", medium: "base" } },
};

const loadSettingsLabels = createPhiFormLabelSetLoader(
  () => import("./trees/admin-access-label-set").then((module) => module.getPhiAdminAccessLabels),
  (labels) => ({ ...labels.settingsForm, actions: { submitLabel: labels.settingsForm.save } }),
);

const loadGrantLabels = createPhiFormLabelSetLoader(
  () => import("./trees/admin-access-label-set").then((module) => module.getPhiAdminAccessLabels),
  (labels) => labels.grantForm,
);

export const PHI_ACCESS_RUNTIME_MODULE_FORMS = [
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_ACCESS_RUNTIME_MODULE_ID,
    areas: ["admin"],
    formId: PHI_ACCESS_FORM_IDS.settings,
    version: 1,
    flags: 0,
    title: "Visitor log settings",
    description: "How the Site sends, and Core keeps, the page requests it records.",
    category: "forms",
    tags: ["settings", "access", "admin"],
    descriptor: settingsDescriptor,
    submitHandlerKey: PHI_ACCESS_FORM_HANDLER_KEYS.settings,
    loadLabels: loadSettingsLabels,
  }),
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_ACCESS_RUNTIME_MODULE_ID,
    areas: ["admin"],
    formId: PHI_ACCESS_FORM_IDS.grant,
    version: 1,
    flags: 0,
    title: "Grant visitor records",
    description: "The fields of the Site's access records an Add-on may read.",
    category: "forms",
    tags: ["access", "add-ons", "admin"],
    descriptor: grantDescriptor,
    submitHandlerKey: PHI_ACCESS_FORM_HANDLER_KEYS.grant,
    loadLabels: loadGrantLabels,
  }),
] as const;
