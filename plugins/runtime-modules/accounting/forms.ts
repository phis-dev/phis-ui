import { createPhiFormLabelSetLoader } from "../../../components/forms/shared-form-loaders";
import type { PhiFormDescriptor, PhiFormFieldDescriptor, PhiFormHandlerProviderDescriptor } from "../../../types";
import {
  createPhiSharedFormProviderKey,
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
} from "../../../components/forms/form-provider-contract";
import { definePhiRuntimeModuleForm } from "../../../components/forms/form-registry";
import { phiFormLabel as label, phiFormRequired as required } from "../../../components/forms/form-descriptor-text";
import type { PHIS_ENTITLEMENT_DELIVERY_LABEL_MAX } from "@phis/contracts/entitlements";
import {
  PHI_ACCOUNTING_ENTITLEMENT_PRODUCTS_DATA_PROVIDER_KEY,
  PHI_ACCOUNTING_FORM_HANDLER_KEYS,
  PHI_ACCOUNTING_FORM_IDS,
  PHI_ACCOUNTING_RUNTIME_MODULE_ID,
} from "./ids";

/** Core's longest link text; typed against the contract's constant, so a change there fails here. */
const LINK_LABEL_MAX: typeof PHIS_ENTITLEMENT_DELIVERY_LABEL_MAX = 80;

const show = (key: "entry" | "current", text: string): PhiFormFieldDescriptor => ({
  key,
  fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.display,
  label: label(key, text),
});

/**
 * A delivery reported or corrected by staff (`POST /api/site/accounting/entitlements/{entryId}/delivery`
 * with `{ product, state, link?, linkLabel? }`, Admin and Accountant): for one product the entry delivers --
 * its own or a part of its bundle -- how far it is delivered, and where the member finds it. The dialog opens
 * on the entry's `delivery` record, which names the entry, shows how far each product is delivered now, and
 * starts on its first product and that product's state.
 *
 * Core reads the body strictly, so the Form sends nothing else: `entryId` fills the address and leaves the
 * body, the two lines it shows are `display` fields. The link is the `link-target` field, a Page of the App
 * Area (Core keeps the Page's reference and refuses an address elsewhere). It starts empty and is sent only
 * where somebody set it -- a Page replaces the link, None after a Page removes it (`null`); left alone it is
 * absent and Core keeps the link the product has. Its words are read only beside a link and are the
 * product's title where they are left empty.
 */
const ENTITLEMENT_DELIVERY_DESCRIPTOR: PhiFormDescriptor = {
  schemaVersion: 1,
  key: PHI_ACCOUNTING_FORM_IDS.entitlementDelivery,
  labelSetKey: "@phis/ui/modules/accounting/labels/entitlement-delivery-form",
  fields: [
    { key: "entryId", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
    show("entry", "Entitlement"),
    show("current", "Delivered now"),
    {
      key: "product",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("product", "Product"),
      description: label("product_hint", "The entitlement's own product, or a part of its bundle."),
      optionsProvider: {
        providerKey: PHI_ACCOUNTING_ENTITLEMENT_PRODUCTS_DATA_PROVIDER_KEY,
        dependencies: [{ param: "entryId", source: "form", valuePath: "entryId", required: true }],
      },
      validation: required("product_required", "Choose the product."),
    },
    {
      key: "state",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.select,
      label: label("state", "State"),
      options: [
        { value: "pending", label: label("state_pending", "Pending") },
        { value: "delivered", label: label("state_delivered", "Delivered") },
        { value: "failed", label: label("state_failed", "Failed") },
      ],
      validation: required("state_required", "Choose how far it is delivered."),
    },
    {
      key: "link",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.linkTarget,
      label: label("link", "Link"),
      description: label(
        "link_hint",
        "Where the member finds it: a Page of the App. Left as it is, the current link stays; a Page replaces it, and None after a Page removes it.",
      ),
      config: { area: "app" },
    },
    {
      key: "linkLabel",
      fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text,
      label: label("link_label", "Link text"),
      description: label("link_label_hint", "What the link says. Empty: the product's title."),
      visibleWhen: { source: "form", valuePath: "link", operator: "truthy" },
      validation: [{
        providerKey: PHI_FORM_VALIDATION_PROVIDER_KEYS.maxLength,
        message: label("link_label_length", "At most 80 characters."),
        config: { max: LINK_LABEL_MAX },
      }],
    },
  ],
};

/*
 * Relayed to Core's Accounting route with the session: who may report a delivery -- the Site roles Admin and
 * Accountant, never a Maintainer -- and which products an entry delivers is Core's to settle there.
 */
export const PHI_ACCOUNTING_FORM_HANDLER_PROVIDER_DESCRIPTORS = [
  {
    phase: "submit",
    category: "site",
    transport: "relay",
    endpointKey: null,
    csrfPath: null,
    requiresCsrf: false,
    credentialPolicy: "site-session",
    key: createPhiSharedFormProviderKey("handler", "accounting-entitlement-delivery"),
    ownerModuleId: PHI_ACCOUNTING_RUNTIME_MODULE_ID,
    title: "Report a product's delivery for an entitlement",
    handlerKey: PHI_ACCOUNTING_FORM_HANDLER_KEYS.entitlementDelivery,
    method: "POST",
    upstreamPath: "/api/site/accounting/entitlements/{entryId}/delivery",
  },
] satisfies readonly PhiFormHandlerProviderDescriptor[];

const loadDeliveryLabels = createPhiFormLabelSetLoader(
  () => import("./trees/accounting-customer-file-label-set").then((module) => module.getPhiAccountingEntitlementDeliveryFormLabels),
);

export const PHI_ACCOUNTING_RUNTIME_MODULE_FORMS = [
  definePhiRuntimeModuleForm({
    ownerModuleId: PHI_ACCOUNTING_RUNTIME_MODULE_ID,
    areas: ["accounting"],
    formId: PHI_ACCOUNTING_FORM_IDS.entitlementDelivery,
    version: 1,
    flags: 0,
    title: "Set a delivery",
    description: "How far a product of a member's entitlement is delivered, and where they find it.",
    category: "forms",
    tags: ["entitlements", "delivery"],
    descriptor: ENTITLEMENT_DELIVERY_DESCRIPTOR,
    submitHandlerKey: PHI_ACCOUNTING_FORM_HANDLER_KEYS.entitlementDelivery,
    loadLabels: loadDeliveryLabels,
  }),
] as const;
