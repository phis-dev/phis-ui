import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  createPhiSharedFormProviderKey,
} from "../../../components/forms/form-provider-contract";
import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import { phiFormLabel as label, phiFormRequired as required } from "../../../components/forms/form-descriptor-text";
import { createPhiFormId } from "../../../types/form-id";
import type { PhiFormDescriptor, PhiFormHandlerProviderDescriptor } from "../../../types/form-descriptor";
import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import { PHI_EDITOR_RUNTIME_MODULE_ID } from "./ids";

export const PHI_EDITOR_TEXT_FORM_ID = createPhiFormId(PHI_SHARED_PACKAGE_NAME, "editor/text");

const PHI_EDITOR_TEXT_HANDLER_KEY = "editor.text";
const LABEL_SET_KEY = "@phis/ui/modules/editor/labels/forms" as const;

/*
 * One text, saved against the version it was read at: the body of `PUT /api/site/editor/content`. No
 * `place`, so the row keeps where the text is shown; `area` is what relative references resolve against.
 */
const descriptor: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_EDITOR_TEXT_FORM_ID,
  labelSetKey: LABEL_SET_KEY,
  fields: [
    { key: "instanceId", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    { key: "storage", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    { key: "baseVersionId", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    { key: "area", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    {
      key: "value",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.textarea,
      label: label("valueLabel", "Text"),
      description: label(
        "valueDescription",
        "Markdown and HTML show here as their source. Open the text on its Page to edit it as it looks. " +
          "A changed text is new to the translations.",
      ),
      validation: required("valueRequired", "A text is required."),
      config: { rows: 12 },
    },
  ],
};

const loadLabels = createPhiFormLabelSetLoader(
  () => import("./trees/editor-texts-label-set").then((module) => module.getPhiEditorTextsPageLabels),
  (labels) => ({
    valueLabel: labels.form.value,
    valueDescription: labels.form.description,
    valueRequired: labels.form.required,
    saveLabel: labels.form.save,
    savingLabel: labels.form.saving,
    saveError: labels.form.saveError,
  }),
);

export const PHI_EDITOR_RUNTIME_MODULE_FORMS = [
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_EDITOR_RUNTIME_MODULE_ID,
    areas: ["editor"],
    formId: PHI_EDITOR_TEXT_FORM_ID,
    version: 1,
    flags: 0,
    title: "Editor text",
    description: "Edit one text of the Site from the Texts list.",
    category: "forms",
    tags: ["editor", "content"],
    descriptor,
    submitHandlerKey: PHI_EDITOR_TEXT_HANDLER_KEY,
    loadLabels,
  }),
] as const;

export const PHI_EDITOR_FORM_HANDLER_PROVIDER_DESCRIPTORS = [
  {
    key: createPhiSharedFormProviderKey("handler", "editor-text"),
    ownerModuleId: PHI_EDITOR_RUNTIME_MODULE_ID,
    title: "Editor text",
    phase: "submit",
    handlerKey: PHI_EDITOR_TEXT_HANDLER_KEY,
    category: "forms",
    transport: "relay",
    method: "PUT",
    endpointKey: null,
    upstreamPath: "/api/site/editor/content",
    csrfPath: null,
    requiresCsrf: false,
    credentialPolicy: "site-session",
  },
] satisfies readonly PhiFormHandlerProviderDescriptor[];
