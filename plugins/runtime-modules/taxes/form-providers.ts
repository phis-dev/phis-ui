import { createPhiSharedFormProviderKey } from "../../../components/forms/form-provider-contract";
import type { PhiFormHandlerProviderDescriptor } from "../../../types";
import { PHI_TAXES_RUNTIME_MODULE_ID } from "./ids";

export const PHI_TAXES_FORM_HANDLER_KEYS = {
  changeOpen: "site.taxes.change-open",
  changeReplace: "site.taxes.change-replace",
  changeClose: "site.taxes.change-close",
  changeConfirm: "site.taxes.change-confirm",
  changeReject: "site.taxes.change-reject",
  registrationAdd: "site.taxes.registration-add",
  registrationEnd: "site.taxes.registration-end",
  presetImport: "site.taxes.preset-import",
  schedule: "site.taxes.schedule",
} as const;

/*
 * Relayed to Core's routes with the session: who may change the Site's taxes -- the Site roles Admin and
 * Accountant in Accounting, the Admin alone in Settings, never a Maintainer -- and what a change may be is
 * Core's to settle there (phis-server TAXES.md, "Admin routes"). A `{name}` segment of a path is the value
 * of that field, which leaves the body (FORMS.md, "Request shape").
 */
const relay = {
  phase: "submit",
  category: "site",
  transport: "relay",
  endpointKey: null,
  csrfPath: null,
  requiresCsrf: false,
  credentialPolicy: "site-session",
  ownerModuleId: PHI_TAXES_RUNTIME_MODULE_ID,
} as const;

export const PHI_TAXES_FORM_HANDLER_PROVIDER_DESCRIPTORS = [
  {
    ...relay,
    key: createPhiSharedFormProviderKey("handler", "taxes-change-open"),
    title: "Propose a new tax rate row",
    handlerKey: PHI_TAXES_FORM_HANDLER_KEYS.changeOpen,
    method: "POST",
    upstreamPath: "/api/site/accounting/taxes/profiles/{profile}/changes",
  },
  {
    ...relay,
    key: createPhiSharedFormProviderKey("handler", "taxes-change-replace"),
    title: "Propose a change of a tax rate row",
    handlerKey: PHI_TAXES_FORM_HANDLER_KEYS.changeReplace,
    method: "POST",
    upstreamPath: "/api/site/accounting/taxes/profiles/{profile}/changes",
  },
  {
    ...relay,
    key: createPhiSharedFormProviderKey("handler", "taxes-change-close"),
    title: "Propose closing a tax rate row",
    handlerKey: PHI_TAXES_FORM_HANDLER_KEYS.changeClose,
    method: "POST",
    upstreamPath: "/api/site/accounting/taxes/profiles/{profile}/changes",
  },
  {
    ...relay,
    key: createPhiSharedFormProviderKey("handler", "taxes-change-confirm"),
    title: "Confirm a tax rate change on another day",
    handlerKey: PHI_TAXES_FORM_HANDLER_KEYS.changeConfirm,
    method: "POST",
    upstreamPath: "/api/site/accounting/taxes/changes/{id}/confirm",
  },
  {
    ...relay,
    key: createPhiSharedFormProviderKey("handler", "taxes-change-reject"),
    title: "Reject a tax rate change",
    handlerKey: PHI_TAXES_FORM_HANDLER_KEYS.changeReject,
    method: "POST",
    upstreamPath: "/api/site/accounting/taxes/changes/{id}/reject",
  },
  {
    ...relay,
    key: createPhiSharedFormProviderKey("handler", "taxes-registration-add"),
    title: "Add tax registrations",
    handlerKey: PHI_TAXES_FORM_HANDLER_KEYS.registrationAdd,
    method: "POST",
    upstreamPath: "/api/site/accounting/taxes/profiles/{profile}/registrations",
  },
  {
    ...relay,
    key: createPhiSharedFormProviderKey("handler", "taxes-registration-end"),
    title: "End a tax registration",
    handlerKey: PHI_TAXES_FORM_HANDLER_KEYS.registrationEnd,
    method: "POST",
    upstreamPath: "/api/site/accounting/taxes/profiles/{profile}/registrations/{id}/end",
  },
  {
    ...relay,
    key: createPhiSharedFormProviderKey("handler", "taxes-preset-import"),
    title: "Import a tax rate preset",
    handlerKey: PHI_TAXES_FORM_HANDLER_KEYS.presetImport,
    method: "POST",
    upstreamPath: "/api/site/accounting/taxes/profiles/{profile}/import",
  },
  {
    ...relay,
    key: createPhiSharedFormProviderKey("handler", "taxes-schedule"),
    title: "Set how often the rate sources are asked",
    handlerKey: PHI_TAXES_FORM_HANDLER_KEYS.schedule,
    method: "PUT",
    upstreamPath: "/api/site/settings/taxes/sources/schedule",
  },
] satisfies readonly PhiFormHandlerProviderDescriptor[];
