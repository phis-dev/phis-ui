import type { PhiFormHandlerProviderDescriptor } from "../../../types";
import { createPhiSharedFormProviderKey } from "../../../components/forms/form-provider-contract";
import { PHI_ACCESS_RUNTIME_MODULE_ID } from "./ids";

export const PHI_ACCESS_FORM_HANDLER_KEYS = {
  settings: "site.access.settings",
  grant: "site.access.grant",
} as const;

const PHI_ACCESS_FORM_HANDLER_PROVIDER_KEYS = {
  settings: createPhiSharedFormProviderKey("handler", "access-settings"),
  grant: createPhiSharedFormProviderKey("handler", "access-grant"),
} as const;

/**
 * Relayed to Core's Site Admin routes with the session: who may change the recording or grant an Add-on its
 * records is Core's to settle there (Site Admin only), never the page's.
 *
 * The grant's `{addonId}` fills the address from the Form's own field and leaves the body, which is
 * `{ fields }` and nothing else (FORMS.md, "Request shape").
 */
export const PHI_ACCESS_FORM_HANDLER_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_ACCESS_FORM_HANDLER_PROVIDER_KEYS.settings,
    ownerModuleId: PHI_ACCESS_RUNTIME_MODULE_ID,
    title: "Visitor log settings",
    phase: "submit",
    handlerKey: PHI_ACCESS_FORM_HANDLER_KEYS.settings,
    category: "site",
    transport: "relay",
    method: "PUT",
    endpointKey: null,
    upstreamPath: "/api/site/admin/access-records",
    csrfPath: null,
    requiresCsrf: false,
    credentialPolicy: "site-session",
  },
  {
    key: PHI_ACCESS_FORM_HANDLER_PROVIDER_KEYS.grant,
    ownerModuleId: PHI_ACCESS_RUNTIME_MODULE_ID,
    title: "Grant an Add-on the visitor log",
    phase: "submit",
    handlerKey: PHI_ACCESS_FORM_HANDLER_KEYS.grant,
    category: "site",
    transport: "relay",
    method: "PUT",
    endpointKey: null,
    upstreamPath: "/api/site/admin/access-log-grants/{addonId}",
    csrfPath: null,
    requiresCsrf: false,
    credentialPolicy: "site-session",
  },
] satisfies readonly PhiFormHandlerProviderDescriptor[];
